// ================================================================
//  重力跑者 — 固定步長主迴圈
//
//  - 模擬固定 60 tick/s：rAF 只負責「現在應該跑到第幾個 tick」，用累積器補足；
//    單幀最多追 maxCatchUpTicks 個 tick，超過的時間直接丟掉（卡頓後不會螺旋失控）。
//  - 輸入以 event.timeStamp 換算成 tick（在消化時才換算，所以丟時間後也對得上），
//    掉幀時事件只是晚一點被處理，仍套用在它發生的那個 tick，不會丟、也不會延後；
//    若事件送到時那個 tick 已經算過了，倒回快照重算（最多 maxRollbackTicks 個 tick）。
//  - 渲染用 alpha（tick 之間的比例）內插，90/120Hz 螢幕也順。
//
//  用法：
//    const loop = useRunLoop({ render, onStep, onOver })
//    loop.newRun({ seed, players, mode }); loop.start()
//    loop.queueFlip(playerIndex, event.timeStamp)
// ================================================================
import { shallowRef, ref, onUnmounted } from 'vue'
import { createSim } from '@gr-sim/index.mjs'
import { GR, CHUNKS, TICK_MS } from '../data/constants.js'

const capture = s => ({ chaseX: s.chaseX, chars: s.chars.map(c => ({ x: c.x, y: c.y, g: c.g, alive: c.alive })) })

export function useRunLoop({ render, onStep, onDeath, onOver, maxCatchUp = GR.loop.maxCatchUpTicks, maxRollback = GR.loop.maxRollbackTicks } = {}) {
  const sim = shallowRef(null)
  const running = ref(false)
  const tick = ref(0)
  let prev = null
  let raf = 0
  let startTime = 0
  let overFired = false
  let pending = [] // [{ player, ts }]，依時間順序
  const stats = { droppedTicks: 0, lateInputs: 0, maxLateTicks: 0, rollbacks: 0, rolledBackTicks: 0, inputs: 0 }
  let devLog = null // 開發模式：tick → 實際套用的輸入遮罩（驗證倒回重算用）
  // 已通知頁面（音效、碎片）的死亡。死亡當下就通知；倒回重算不會越過任何已發生的死亡，
  // 所以通知過的人不會被「救活」。
  let announced = []
  let history = [] // 最近 maxRollback 個 tick：{ tick, before(快照), mask, events }

  function newRun({ seed, players = 1, mode = 'endless' }) {
    stop()
    sim.value = createSim({ config: GR, chunks: CHUNKS, seed, players, mode })
    prev = capture(sim.value.state)
    pending = []
    overFired = false
    tick.value = 0
    stats.droppedTicks = 0
    stats.lateInputs = 0
    stats.maxLateTicks = 0
    stats.rollbacks = 0
    stats.rolledBackTicks = 0
    stats.inputs = 0
    history = []
    announced = []
    // 開發模式才有：自動化測試讀模擬狀態用（production build 會整段移除）
    if (import.meta.env.DEV) {
      devLog = {}
      globalThis.__grRun = { sim: sim.value, stats, queueFlip, inputLog: devLog, replay: o => createSim({ config: GR, chunks: CHUNKS, ...o }) }
    }
    drawOnce()
    return sim.value
  }

  function drawOnce(now = performance.now()) {
    if (sim.value) render?.({ sim: sim.value, prev, alpha: 1, now, announced })
  }

  function start(now = performance.now()) {
    if (!sim.value || running.value) return
    startTime = now - sim.value.state.tick * TICK_MS
    running.value = true
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(frame)
  }

  // 暫停：停止推進與渲染；恢復時把時間軸接回目前 tick
  function pause() {
    running.value = false
    cancelAnimationFrame(raf)
    pending = []
  }

  function stop() {
    pause()
  }

  /** 記錄一次翻轉（時間戳換 tick 在 frame 裡做）；不在跑時回傳 false */
  function queueFlip(player, ts) {
    if (!running.value || !sim.value || sim.value.isOver()) return false
    const now = performance.now()
    // event.timeStamp 與 performance.now 同一時間基準；異常值（舊瀏覽器、合成事件）改用現在
    const t = Number.isFinite(ts) && ts > now - 2000 && ts <= now + 50 ? ts : now
    pending.push({ player, ts: t })
    stats.inputs++
    return true
  }

  const tickOfTs = ts => Math.floor((ts - startTime) / TICK_MS) + 1

  // 晚到的輸入（事件在「它那個 tick 已經算完」之後才送到，例如卡頓時）：
  // 倒回那個 tick 之前的快照，補上翻轉後重算到現在。確定性模擬讓重算結果與「準時收到」完全相同。
  function rollback(s, late) {
    // 不倒回到最近一次死亡（含）之前：死亡已播過音效、爆過碎片，不能再改寫
    const lastDeath = s.state.chars.reduce((m, c) => (c.alive ? m : Math.max(m, c.deathTick)), -1)
    const base = history.length ? history[0].tick : Infinity
    const oldest = Math.max(base, lastDeath + 1)
    const fixable = []
    for (const p of late) {
      const tp = tickOfTs(p.ts)
      stats.lateInputs++
      stats.maxLateTicks = Math.max(stats.maxLateTicks, s.state.tick + 1 - tp)
      if (tp >= oldest) fixable.push({ ...p, tp })
      else pending.push(p) // 超出可倒回範圍（或在死亡之前）：下一 tick 套用
    }
    if (!fixable.length) return
    let from = history.length
    for (const p of fixable) {
      const j = p.tp - base
      history[j].mask |= 1 << p.player
      from = Math.min(from, j)
    }
    s.restore(history[from].before)
    for (let j = from; j < history.length; j++) {
      const h = history[j]
      h.before = s.snapshot()
      const ev = s.step(h.mask)
      if (devLog && h.mask) devLog[h.tick] = h.mask
      // 只送出「重算後新出現」的事件（例如補上的翻轉音效），已播過的不重播
      const fresh = ev.map((e, i) => e & ~(h.events[i] ?? 0))
      h.events = ev
      if (fresh.some(Boolean)) onStep?.(fresh, s, h.mask)
      if (s.isOver()) { history.length = j + 1; break }
    }
    stats.rollbacks++
    stats.rolledBackTicks += history.length - from
  }

  function stepOnce(s, mask) {
    const before = s.snapshot()
    const events = s.step(mask)
    history.push({ tick: s.state.tick, before, mask, events })
    if (devLog && mask) devLog[s.state.tick] = mask
    if (history.length > maxRollback) history.shift()
    onStep?.(events, s, mask)
  }

  function frame(now) {
    if (!running.value) return
    raf = requestAnimationFrame(frame)
    const s = sim.value
    let n = Math.floor((now - startTime) / TICK_MS) - s.state.tick
    if (n > maxCatchUp) {
      startTime += (n - maxCatchUp) * TICK_MS
      stats.droppedTicks += n - maxCatchUp
      n = maxCatchUp
    }
    if (pending.length && !s.isOver()) {
      const late = pending.filter(p => tickOfTs(p.ts) <= s.state.tick)
      if (late.length) {
        pending = pending.filter(p => tickOfTs(p.ts) > s.state.tick)
        rollback(s, late)
      }
    }
    for (let k = 0; k < n && !s.isOver(); k++) {
      const t = s.state.tick + 1
      let mask = 0
      if (pending.length) {
        const rest = []
        for (const p of pending) {
          const bit = 1 << p.player
          // 每 tick 每人最多一次；同一人多出來的留到下一 tick（實際上會被冷卻擋掉）
          if (tickOfTs(p.ts) <= t && !(mask & bit)) mask |= bit
          else rest.push(p)
        }
        pending = rest
      }
      stepOnce(s, mask)
    }
    prev = history.length ? capture(history[history.length - 1].before) : capture(s.state)
    tick.value = s.state.tick
    settleDeaths(s)
    if (s.isOver() && !overFired) {
      overFired = true
      onOver?.(s)
    }
    const alpha = s.isOver() ? 1 : Math.min(1, Math.max(0, (now - startTime) / TICK_MS - s.state.tick))
    render?.({ sim: s, prev, alpha, now, announced })
  }

  function settleDeaths(s) {
    s.state.chars.forEach((c, i) => {
      if (c.alive || announced[i]) return
      announced[i] = true
      onDeath?.(i, s)
    })
  }

  onUnmounted(stop)

  return { sim, running, tick, stats, newRun, start, pause, stop, queueFlip, drawOnce }
}
