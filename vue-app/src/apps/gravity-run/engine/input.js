// ================================================================
//  重力跑者 — 輸入：pointerdown / 鍵盤 → 翻轉事件（帶 event.timeStamp）
//
//  時間戳由 useRunLoop 換算成 tick，所以畫面掉幀也不會吃掉或延後翻轉。
//  單人：整個元素任意位置、空白鍵 / ↑ / ↓ / W / S。
//  同機：依 pointerdown 座標決定所屬觸控區並綁定 pointerId 直到放開；
//        同區已有手指時，第二指不再翻轉；區與區交界 8px 死區；
//        pointercancel（系統手勢打斷）時該區暫停輸入一下，而不是判死。
// ================================================================

const SINGLE_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'])
// 桌機測試用：同機每位玩家一個鍵
export const LOCAL_KEYS = [['KeyA', 'A'], ['KeyL', 'L'], ['KeyZ', 'Z'], ['KeyM', 'M']]

// 按到按鈕、連結、輸入框時不算翻轉（HUD 的暫停／音效鍵）
const isControl = el => !!el?.closest?.('button, a, input, select, label, [data-no-flip]')
// 鍵盤：只有焦點在輸入框或疊層選單（暫停、結算）裡才讓給瀏覽器。
// 焦點停在 HUD 按鈕上時（例如剛用滑鼠點過音效鍵）空白鍵仍然是翻轉，不會變成再按一次那顆按鈕。
const keyBelongsToUi = el => !!el?.closest?.('input, select, textarea, [data-no-flip]')

/** 單人輸入 */
export function createSingleInput(el, onFlip) {
  const down = (e) => {
    if (e.button > 0 || isControl(e.target)) return
    e.preventDefault()
    onFlip(e.timeStamp)
  }
  const key = (e) => {
    if (!SINGLE_KEYS.has(e.code) || e.repeat || keyBelongsToUi(e.target)) return
    e.preventDefault()
    onFlip(e.timeStamp)
  }
  el.addEventListener('pointerdown', down)
  window.addEventListener('keydown', key)
  return () => {
    el.removeEventListener('pointerdown', down)
    window.removeEventListener('keydown', key)
  }
}

/**
 * 觸控區版型（相對於可點區域的 0..1 比例），依玩家序號排列。
 *  2 人：左右半；3 人：三欄；4 人：quad（左上、右上、左下、右下）或 columns（四欄）
 */
export function zoneLayout(count, layout4 = 'quad') {
  if (count === 4 && layout4 === 'quad') {
    return [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ]
  }
  const n = Math.max(1, count)
  return Array.from({ length: n }, (_, i) => ({ x: i / n, y: 0, w: 1 / n, h: 1 }))
}

/** (px, py) 落在哪一區；在內部交界 deadzone 內或區外回傳 -1 */
export function zoneAt(zones, px, py, width, height, deadzone) {
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]
    const x0 = z.x * width
    const y0 = z.y * height
    const x1 = (z.x + z.w) * width
    const y1 = (z.y + z.h) * height
    if (px < x0 || px >= x1 || py < y0 || py >= y1) continue
    // 只有內部交界有死區，螢幕外緣沒有
    if (z.x > 0 && px - x0 < deadzone) return -1
    if (z.x + z.w < 0.999 && x1 - px < deadzone) return -1
    if (z.y > 0 && py - y0 < deadzone) return -1
    if (z.y + z.h < 0.999 && y1 - py < deadzone) return -1
    return i
  }
  return -1
}

/**
 * 同機觸控區輸入。
 * @param {HTMLElement} el 觸控區容器（座標以它的 content box 計算；安全區用 CSS padding 內縮）
 * @param {object} opt
 * @param {() => Array} opt.getZones  zoneLayout 的結果
 * @param {(player:number, timeStamp:number) => void} opt.onFlip
 * @param {number} opt.deadzone
 * @param {number} opt.cancelPauseMs
 */
export function createZoneInput(el, { getZones, onFlip, deadzone = 8, cancelPauseMs = 250, keyboard = true }) {
  const owner = new Map() // pointerId → zone
  const pausedUntil = []

  function rect() {
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    const pl = parseFloat(cs.paddingLeft) || 0
    const pt = parseFloat(cs.paddingTop) || 0
    const pr = parseFloat(cs.paddingRight) || 0
    const pb = parseFloat(cs.paddingBottom) || 0
    return { left: r.left + pl, top: r.top + pt, width: r.width - pl - pr, height: r.height - pt - pb }
  }

  const zoneHasPointer = zone => [...owner.values()].includes(zone)

  function down(e) {
    if (e.button > 0 || isControl(e.target)) return
    e.preventDefault()
    const r = rect()
    const zone = zoneAt(getZones(), e.clientX - r.left, e.clientY - r.top, r.width, r.height, deadzone)
    if (zone < 0) return
    const already = zoneHasPointer(zone)
    owner.set(e.pointerId, zone)
    try { el.setPointerCapture?.(e.pointerId) } catch { /* 部分瀏覽器對觸控不支援 */ }
    if (already) return // 同區第二指：只算一次
    if ((pausedUntil[zone] ?? 0) > e.timeStamp) return
    onFlip(zone, e.timeStamp)
  }
  function up(e) {
    owner.delete(e.pointerId)
  }
  function cancel(e) {
    const zone = owner.get(e.pointerId)
    owner.delete(e.pointerId)
    if (zone != null) pausedUntil[zone] = e.timeStamp + cancelPauseMs
  }
  function key(e) {
    if (e.repeat || keyBelongsToUi(e.target)) return
    const i = LOCAL_KEYS.findIndex(([code]) => code === e.code)
    if (i < 0 || i >= getZones().length) return
    e.preventDefault()
    onFlip(i, e.timeStamp)
  }
  // 長按不要跳出選單
  const ctxMenu = e => e.preventDefault()

  el.addEventListener('pointerdown', down)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', cancel)
  el.addEventListener('lostpointercapture', up)
  el.addEventListener('contextmenu', ctxMenu)
  if (keyboard) window.addEventListener('keydown', key)
  return () => {
    el.removeEventListener('pointerdown', down)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', cancel)
    el.removeEventListener('lostpointercapture', up)
    el.removeEventListener('contextmenu', ctxMenu)
    if (keyboard) window.removeEventListener('keydown', key)
  }
}
