// 擺盤模式的操作：拖曳盤子（滑鼠、觸控）、點一下轉方向、鍵盤 1～4 拿起、點桌面放下、湯匙
import { reactive, ref, shallowRef, onMounted, onUnmounted } from 'vue'
import { KINDS, CARDS, EVOLVED, MAX_LEVEL, cellsAt, check, inside, place, rotate, spoon } from '@gt-plates/index.mjs'

const DRAG_START = 8 // px；移動超過才算拖曳，否則是點一下（轉方向）
const TOUCH_LIFT = 1.25 // 格；手指會擋住，往上抬一點

export function usePlatesInput(game) {
  const { feel, sfx, save, persist } = game
  const spooning = ref(false)
  const heldIndex = ref(-1)
  const ghost = reactive({ plate: null, x: 0, y: 0, touch: false, hidden: false }) // 還沒到桌面時，跟著手指走的盤子
  const hand = shallowRef(null) // 新手示範的手勢：{ from, to } 螢幕座標
  let held = null, picked = null, press = null, mouse = null

  // sticky = 鍵盤拿起，放開按鍵也不會掉，要點桌面才放
  function hold(i, sticky, e) {
    const S = game.state()
    if (!game.isRunning() || !S.plates[i]) return
    setSpoon(false); picked = null; hand.value = null
    held = { i, plate: S.plates[i], sticky, touch: e?.pointerType === 'touch', x: -9, y: -9, res: { ok: false } }
    heldIndex.value = i
    Object.assign(ghost, { plate: { ...held.plate }, touch: held.touch, hidden: true })
    if (e) aim(e.clientX, e.clientY)
    else if (mouse) aim(...mouse)
  }
  function aim(px, py) {
    if (!held) return
    const S = game.state(), board = game.board(), { cols, rows } = S.map
    const p = board.toCell(px, py - (held.touch ? board.cell() * TOUCH_LIFT : 0))
    const on = p.x > -1 && p.x < cols && p.y > -1 && p.y < rows
    let x = Math.round(p.x), y = Math.round(p.y)
    if (on && !S.towers.some(t => t.x === x && t.y === y && t.kind === held.plate.kind)) { // 靠邊時自動推回桌內
      const cells = cellsAt(held.plate, x, y), xs = cells.map(q => q[0]), ys = cells.map(q => q[1])
      x += Math.max(0, -Math.min(...xs)) - Math.max(0, Math.max(...xs) - cols + 1)
      y += Math.max(0, -Math.min(...ys)) - Math.max(0, Math.max(...ys) - rows + 1)
    }
    Object.assign(held, { px, py, x: on ? x : -9, y: on ? y : -9, res: on ? check(S, held.plate, x, y) : { ok: false } })
    Object.assign(ghost, { x: px, y: py, hidden: on })
  }
  function drop() { held = null; press = null; heldIndex.value = -1; ghost.plate = null }
  function putDown() {
    const S = game.state(), { i, x, y, sticky } = held
    if (!inside(S.map, x, y)) { if (!sticky) drop(); return }
    const r = place(S, i, x, y)
    if (!r.ok) {
      sfx.play('no'); feel.showTip(r.reason, 1300)
      if (!sticky) drop()
      return
    }
    drop()
    if (!save.tips.drag) { save.tips.drag = 1; persist() }
    feel.hideTip()
  }
  function turn(i) {
    const plate = game.state().plates[i]
    if (!plate) return
    rotate(plate)
    sfx.play('turn'); save.tips.turn = 1
    game.refreshPlates()
    if (held?.i === i) { ghost.plate = { ...plate }; if (held.px !== undefined) aim(held.px, held.py) }
  }
  function setSpoon(on) { spooning.value = on; if (on) feel.showTip('點一塊餅乾把它挖掉', 2200) }

  // ── 盤子：按下沒移動就放開 = 轉方向，移動 = 拿起來拖 ──
  function onPlateDown(i, e) {
    if (!game.isRunning() || e.button > 0) return
    if (held) drop()
    press = { i, x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  function onMove(e) {
    if (e.pointerType === 'mouse') mouse = [e.clientX, e.clientY]
    if (press && !held && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG_START) hold(press.i, false, e)
    if (held && (held.sticky || e.pointerId === press?.id)) aim(e.clientX, e.clientY)
  }
  function onUp(e) {
    if (!press || e.pointerId !== press.id) return
    const { i } = press
    press = null
    if (held) { aim(e.clientX, e.clientY); putDown() } else if (game.isRunning()) turn(i)
  }

  // ── 桌面：放下、挖餅乾、看塔 ──
  function onBoardDown(e) {
    if (!game.isRunning() || e.button > 0) return
    const S = game.state(), p = game.board().toCell(e.clientX, e.clientY), x = Math.round(p.x), y = Math.round(p.y)
    if (held?.sticky) { aim(e.clientX, e.clientY); putDown(); return }
    if (spooning.value) { if (spoon(S, x, y)) setSpoon(false); else sfx.play('no'); return }
    const t = S.towers.find(o => o.x === x && o.y === y) ?? null
    picked = picked === t ? null : t
    if (t) feel.showTip(describeTower(S, t), 3200)
  }
  function describeTower(S, t) {
    const k = KINDS[t.kind], need = CARDS[k.key].name
    if (t.level === EVOLVED) return `${k.evoName}：已變身，疊同款再強化`
    const how = t.level === MAX_LEVEL ? `拿到「${need}」就變身` : `升滿 ${MAX_LEVEL} 級${S.cards[k.key] ? '' : `＋「${need}」`}就變身`
    return `${k.name} ${t.level} 級・${k.role}。${how}`
  }

  function onKey(e) {
    if (!game.isRunning() || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
    const key = e.key.toLowerCase()
    if (key >= '1' && key <= '4') { const same = held?.i === key - 1; drop(); if (!same) hold(key - 1, true) }
    else if (key === 'r' && held) turn(held.i)
    else if (key === 'escape') { if (held) drop(); else if (spooning.value) setSpoon(false); else game.pause() }
    else if (key === 'q') game.skill()
    else if (key === 'd') game.reroll()
    else if (key === 'f') game.cycleSpeed()
    else if (key === 'p') game.pause()
  }
  /** 右鍵：轉手上的盤子 */
  function onContextMenu() { if (held) turn(held.i) }

  /** 第一次玩：示範把盤子拖到桌上。plateEl = 要拖的那盤 */
  function showHand(plateEl) {
    const S = game.state(), a = plateEl.getBoundingClientRect()
    feel.showTip(S.toWave > 1 ? '把盤子拖到桌上，蓋出彎彎的路' : '把一盤拖到桌上，蟲子就會出來', 0)
    hand.value = { from: [a.x + a.width / 2, a.y + a.height / 2], to: game.board().toScreen((S.map.cols - 1) / 2, (S.map.rows - 1) / 2) }
  }
  function reset() { drop(); picked = null; hand.value = null; setSpoon(false) }

  const listeners = { pointermove: onMove, pointerup: onUp, pointercancel: drop, keydown: onKey }
  onMounted(() => { for (const [k, f] of Object.entries(listeners)) window.addEventListener(k, f) })
  onUnmounted(() => { for (const [k, f] of Object.entries(listeners)) window.removeEventListener(k, f) })

  return {
    held: () => held, picked: () => picked, drop, reset, showHand,
    spooning, setSpoon, heldIndex, ghost, hand, onPlateDown, onBoardDown, onContextMenu,
  }
}
