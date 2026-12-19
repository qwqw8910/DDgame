// ================================================================
//  重力跑者 — 確定性模擬核心（前端、後端、測試共用；純 ESM、零依賴）
//
//  守則（測試會檢查）：
//    - 固定 60 tick/s，step() 一次 = 一個 tick，不看真實時間
//    - 亂數只用 rng.mjs；不用 Math.random / Date.now / sin / cos / pow / exp
//    - 狀態全是整數的 plain object，可 snapshot()/restore()
//    - 一個模擬內可有 N 名角色，互不碰撞；inputs 是「本 tick 各角色是否翻轉」
//
//  用法：
//    import { createSim } from '@gr-sim/index.mjs'
//    const sim = createSim({ config, chunks, seed: 123, players: 2, mode: 'local' })
//    const events = sim.step(0b01)          // 角色 0 翻轉；也可傳 [true, false]
//    sim.state / sim.snapshot() / sim.restore(snap) / sim.isOver() / sim.result()
//  config = protocol/gravity-run.json，chunks = protocol/gravity-run-chunks.json（呼叫端讀入後傳進來，核心不讀檔）
// ================================================================
import { compileTemplates, createLevel } from './level.mjs'
import { physicsParams, makeChar, stepChar, kill, DEATH_CAUGHT } from './physics.mjs'
import { modeConfig, resultOf, distanceOf } from './modes.mjs'

export { mulberry32, hash32 } from './rng.mjs'
export * from './physics.mjs'
export { ranking, distanceOf, resultOf, MODES } from './modes.mjs'
export {
  EMPTY, SOLID, SPIKE_UP, SPIKE_DOWN, SPIKE_LEFT, SPIKE_RIGHT, isSpike,
  compileTemplates, createLevel, createFixedLevel, generateChunk, tierOf, speedLevelOf, poolFor,
} from './level.mjs'

// 同一份 chunks JSON 只編譯一次
const compiled = new WeakMap()
function templatesFor(config, chunks) {
  let t = compiled.get(chunks)
  if (!t) {
    t = compileTemplates(config, chunks)
    compiled.set(chunks, t)
  }
  return t
}

/** 初始狀態（plain object）。同機多人：偶數號從地板、奇數號從天花板起跑，避免四人疊在一起 */
export function initState(config, { seed, players = 1, mode = 'endless' }) {
  const P = physicsParams(config)
  const { cfg } = modeConfig(config, mode)
  const chars = []
  for (let i = 0; i < players; i++) chars.push(makeChar(P, i % 2 === 1))
  return {
    v: config.simVersion,
    seed: seed >>> 0,
    mode,
    tick: 0,
    chaseX: P.startX - cfg.leadOffset,
    over: 0,
    chars,
  }
}

/** inputs：位元遮罩整數，或布林陣列 */
export function flipOf(inputs, i) {
  if (typeof inputs === 'number') return ((inputs >>> i) & 1) === 1
  return !!(inputs && inputs[i])
}

/**
 * 推進一個 tick（就地修改 state）。
 * @returns {number[]} 每名角色本 tick 的事件位元（EV_*）
 */
export function stepState(state, inputs, ctx) {
  const { level, P, rules, cfg } = ctx
  const events = new Array(state.chars.length).fill(0)
  if (state.over) return events
  const tick = state.tick + 1

  let leader = -Infinity
  for (let i = 0; i < state.chars.length; i++) {
    const c = state.chars[i]
    events[i] = stepChar(c, flipOf(inputs, i), level, P, tick)
    if (c.alive && c.x > leader) leader = c.x
  }

  // 追擊線 / 鏡頭左緣：照所在區塊速度前進，被領先者往前拉（不會倒退）
  let chase = state.chaseX + level.speedAtX(state.chaseX)
  if (leader !== -Infinity && leader - cfg.leadOffset > chase) chase = leader - cfg.leadOffset
  state.chaseX = chase
  for (let i = 0; i < state.chars.length; i++) {
    const c = state.chars[i]
    if (c.alive && c.x + P.size <= chase) events[i] |= kill(c, DEATH_CAUGHT, tick)
  }

  state.tick = tick
  if (rules.isOver(state, cfg)) state.over = 1
  return events
}

export function snapshotState(state) {
  return {
    v: state.v, seed: state.seed, mode: state.mode, tick: state.tick, chaseX: state.chaseX, over: state.over,
    chars: state.chars.map(c => ({ ...c })),
  }
}

/** 狀態雜湊（FNV-1a over 所有整數欄位）：重播比對用 */
export function hashState(state) {
  let h = 0x811C9DC5
  const mix = (n) => {
    // 整數可能超過 32 位元（x 會一直變大），拆高低兩半
    const lo = n | 0
    const hi = Math.floor(n / 4294967296) | 0
    h = Math.imul(h ^ lo, 0x01000193)
    h = Math.imul(h ^ hi, 0x01000193)
  }
  mix(state.seed); mix(state.tick); mix(state.chaseX); mix(state.over)
  for (const c of state.chars) {
    mix(c.x); mix(c.y); mix(c.vy); mix(c.g); mix(c.cd); mix(c.grounded); mix(c.alive)
    mix(c.deathTick); mix(c.death); mix(c.flips); mix(c.blockedTicks)
  }
  return h >>> 0
}

export function createSim({ config, chunks, seed, players = 1, mode = 'endless' }) {
  const templates = templatesFor(config, chunks)
  const P = physicsParams(config)
  const { rules, cfg } = modeConfig(config, mode)
  const level = createLevel(config, templates, seed >>> 0)
  const ctx = { level, P, rules, cfg }
  let state = initState(config, { seed, players, mode })

  return {
    config,
    params: P,
    level,
    get state() { return state },
    step(inputs) { return stepState(state, inputs, ctx) },
    snapshot() { return snapshotState(state) },
    restore(snap) {
      if (snap.seed !== state.seed || snap.mode !== state.mode) throw new Error('snapshot 與模擬的 seed/mode 不同')
      state = snapshotState(snap)
    },
    isOver() { return !!state.over },
    result() { return resultOf(config, state) },
    distance(i = 0) { return distanceOf(config, state.chars[i]) },
    hash() { return hashState(state) },
  }
}
