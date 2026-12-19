// ================================================================
//  重力跑者 — 模式規則（結束條件、結果）
//
//  所有模式共用同一條「追擊線」chaseX：它以所在區塊的速度前進，並被領先的存活者往前拉
//  （chaseX >= 領先者 x - leadOffset）。角色右緣落到追擊線後面就淘汰。
//    endless：單人無盡，追擊線畫在畫面左側
//    local  ：同機多人，追擊線就是鏡頭左緣（落後出畫面 = 淘汰）；剩 1 人存活即結束
//    race   ：連線競速（M2 起用），全員死亡或時間到結束，依存活 tick 排名
//  新模式只要在這裡加一筆，不動物理。
// ================================================================

const aliveCount = state => state.chars.reduce((n, c) => n + (c.alive ? 1 : 0), 0)

export const MODES = {
  endless: {
    isOver: state => aliveCount(state) === 0,
  },
  local: {
    // 只有 1 名角色時等同無盡（全滅才結束）
    isOver: state => (state.chars.length > 1 ? aliveCount(state) <= 1 : aliveCount(state) === 0),
  },
  race: {
    isOver: (state, cfg) => aliveCount(state) === 0 || state.tick >= cfg.timeLimitTicks,
  },
}

export function modeConfig(config, mode) {
  const m = MODES[mode]
  const cfg = config.modes?.[mode]
  if (!m || !cfg) throw new Error(`unknown mode: ${mode}`)
  return { rules: m, cfg }
}

/** 距離（公尺，整數） */
export function distanceOf(config, c) {
  const unit = config.pxPerMeter * config.fp
  return Math.max(0, Math.floor((c.x - config.physics.startX) / unit))
}

/**
 * 名次：存活者在前（依距離），已淘汰者依死亡 tick 由晚到早，同 tick 依距離、再依序號。
 * @returns {number[]} 角色序號，第一名在前
 */
export function ranking(state) {
  return state.chars
    .map((c, i) => ({ c, i }))
    .sort((a, b) => {
      if (a.c.alive !== b.c.alive) return b.c.alive - a.c.alive
      if (!a.c.alive && a.c.deathTick !== b.c.deathTick) return b.c.deathTick - a.c.deathTick
      if (a.c.x !== b.c.x) return b.c.x - a.c.x
      return a.i - b.i
    })
    .map(e => e.i)
}

/**
 * 本局結果。
 *  local：winner = 最後存活者序號；全員同 tick 死亡 → winner = -1（平手重賽）
 */
export function resultOf(config, state) {
  const order = ranking(state)
  const alive = state.chars.map((c, i) => (c.alive ? i : -1)).filter(i => i >= 0)
  let winner = -1
  if (state.mode === 'local' && state.chars.length > 1) {
    if (alive.length === 1) winner = alive[0]
  } else {
    winner = order[0]
  }
  return {
    tick: state.tick,
    winner,
    draw: state.mode === 'local' && state.chars.length > 1 && alive.length === 0,
    ranking: order,
    distances: state.chars.map(c => distanceOf(config, c)),
  }
}
