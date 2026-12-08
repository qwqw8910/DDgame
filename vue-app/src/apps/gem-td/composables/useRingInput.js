// 環形接力盤面的輸入：拖拉平移、雙指縮放、點擊放塔、切換區域、空白鍵拖拉。
import { onMounted, onUnmounted, toRaw } from 'vue'
import { scrollSidePanel } from '../components/board/boardShared.js'

const TAP_MOVE = 10 // 觸控：位移 < 10px 才算點擊
const TAP_MS = 250 // 觸控：按住 < 250ms 才算點擊
const DRAG_MOVE_MOUSE = 5 // 滑鼠：位移超過這麼多像素才算拖拉

function isTyping(t) {
  return t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(t.tagName))
}

export function useRingInput({ canvasRef, cam, relay, watchIndex, follow, hover, armed, spaceDown, props, emit, invalidate }) {
  const pointers = new Map() // id → { x, y, sx, sy, t0, type, from }
  let dragged = false // 這一次手勢已經是平移或縮放：放開時不算點擊
  let pinchDist = 0
  let lastTap = { t: 0, zone: -1, x: -1, y: -1 }
  const layout = () => relay()?.layout

  // 世界座標落在哪一區的哪一格；不在任何區回傳 null
  function hitZone(w) {
    const l = layout()
    if (!l) return null
    for (let i = 0; i < l.zones.length; i++) {
      const o = l.zones[i].origin
      const x = Math.floor(w.x - o.x)
      const y = Math.floor(w.y - o.y)
      if (x >= 0 && y >= 0 && x < l.size && y < l.size) return { zone: i, x, y }
    }
    return null
  }

  function localPos(e) {
    const r = canvasRef.value.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const pinchLength = () => {
    const [a, b] = [...pointers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  function onDown(e) {
    canvasRef.value.setPointerCapture(e.pointerId)
    const pos = localPos(e)
    pointers.set(e.pointerId, { ...pos, sx: pos.x, sy: pos.y, t0: performance.now(), type: e.pointerType, from: pointers.size === 0 ? nearestZone() : -1 })
    if (pointers.size === 1) dragged = false
    if (e.pointerType === 'mouse' && spaceDown.value) dragged = true // 空白鍵加拖拉：一按下就是平移
    if (pointers.size === 2) {
      dragged = true // 雙指：整次手勢都不算點擊
      pinchDist = pinchLength()
    }
    cam.anim = null
  }

  function onMove(e) {
    const pos = localPos(e)
    if (e.pointerType === 'mouse') {
      const hit = hitZone(cam.worldOf(pos))
      hover.value = hit && hit.zone === watchIndex() ? hit : null
    }
    const p = pointers.get(e.pointerId)
    if (!p) return

    if (pointers.size === 2) {
      // 捏合縮放，同時跟著兩指中點平移
      const [a, b] = [...pointers.values()]
      const beforeMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      p.x = pos.x
      p.y = pos.y
      const midNow = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const dist = pinchLength()
      cam.x -= (midNow.x - beforeMid.x) / cam.scale
      cam.y -= (midNow.y - beforeMid.y) / cam.scale
      if (pinchDist > 0) cam.zoomAt(dist / pinchDist, midNow.x, midNow.y)
      else { cam.clamp(); invalidate() }
      pinchDist = dist
      return
    }

    const moved = Math.hypot(pos.x - p.sx, pos.y - p.sy)
    if (!dragged && moved >= (p.type === 'mouse' ? DRAG_MOVE_MOUSE : TAP_MOVE)) dragged = true
    if (dragged) {
      follow.value = false
      cam.x -= (pos.x - p.x) / cam.scale
      cam.y -= (pos.y - p.y) / cam.scale
      cam.clamp()
      invalidate()
    }
    p.x = pos.x
    p.y = pos.y
  }

  function onUp(e) {
    const p = pointers.get(e.pointerId)
    const pos = localPos(e)
    const wasOnly = pointers.size === 1
    pointers.delete(e.pointerId)
    if (p && wasOnly && dragged && p.type !== 'mouse' && e.type === 'pointerup') snapToZone(p.from, pos.x - p.sx)
    if (!p || !wasOnly || dragged || e.type !== 'pointerup') return
    // 觸控：位移 < 10px 且按住 < 250ms 才是點擊（滑鼠沒有時間限制）
    if (p.type !== 'mouse' && performance.now() - p.t0 >= TAP_MS) return
    tap(hitZone(cam.worldOf(pos)), p.type)
  }

  function tap(hit, pointerType) {
    const now = performance.now()
    const again = hit && now - lastTap.t < 300 && lastTap.zone === hit.zone && lastTap.x === hit.x && lastTap.y === hit.y
    lastTap = hit ? { t: now, zone: hit.zone, x: hit.x, y: hit.y } : { t: 0, zone: -1, x: -1, y: -1 }
    if (again && pointerType === 'mouse') return // 雙擊的第二下交給 dblclick（聚焦），不再放一次
    if (!hit) {
      emit('clear')
      return
    }
    const zones = relay().zones
    // 點到別區：切換成那一區（單人可操作那一區、多人是改看那一區）
    if (hit.zone !== watchIndex()) {
      armed.value = null
      emit('zone', zones[hit.zone].id)
      return
    }
    const v = toRaw(props.view)
    const tower = v.towers.find(t => t.x === hit.x && t.y === hit.y)
    if (tower) {
      armed.value = null
      emit('tower', tower)
      return
    }
    if (!props.pendingGem) {
      emit('clear')
      return
    }
    const confirmed = pointerType === 'mouse' || (armed.value?.x === hit.x && armed.value?.y === hit.y)
    if (confirmed) {
      armed.value = null
      emit('cell', hit.x, hit.y)
    } else {
      armed.value = { x: hit.x, y: hit.y }
    }
  }

  function onDblClick(e) {
    const hit = hitZone(cam.worldOf(localPos(e)))
    if (!hit) return
    if (hit.zone !== watchIndex()) emit('zone', relay().zones[hit.zone].id)
    cam.focusZone(hit.zone)
  }

  function onWheel(e) {
    if (scrollSidePanel(e, canvasRef.value)) return
    // 滾輪不再縮放地圖（縮放用按鈕）；只有橫向滾動或 Shift＋滾輪：左右平移
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      follow.value = false
      cam.anim = null
      cam.x += (e.deltaX || e.deltaY) / cam.scale
      cam.clamp()
      invalidate()
    }
  }

  function jumpZone(i) {
    const z = relay()?.zones[i]
    if (!z) return
    follow.value = false
    emit('zone', z.id)
    cam.focusZone(i)
  }

  // 觸控滑動放開：整區大小的縮放下，吸附到最近的一區（放大看細節時不吸附）
  function nearestZone() {
    const l = layout()
    const c = cam.center()
    let best = 0
    let bestD = Infinity
    l?.zones.forEach((z, i) => {
      const d = Math.hypot(z.cx - c.x, z.cy - c.y)
      if (d < bestD) { bestD = d; best = i }
    })
    return best
  }
  // from：開始滑動時的那一區；dx：這次滑了多少像素。滑超過一小段就直接換到相鄰的一區（區與區隔很遠，不用拖好幾下）
  function snapToZone(from, dx) {
    const l = layout()
    if (!l || follow.value || cam.zoomLevel() > 1.05) return
    const n = l.zones.length
    const best = Math.abs(dx) > 40 && from >= 0 ? Math.min(n - 1, Math.max(0, from + (dx < 0 ? 1 : -1))) : nearestZone()
    if (best !== watchIndex()) emit('zone', relay().zones[best].id)
    cam.focusZone(best)
  }

  function stepZone(d) {
    const zones = relay()?.zones
    if (!zones?.length) return
    const i = (watchIndex() + d + zones.length) % zones.length
    follow.value = false
    emit('zone', zones[i].id)
    cam.focusZone(i)
  }

  function toggleFollow() {
    follow.value = !follow.value
    if (follow.value && cam.zoomLevel() < 0.6) cam.animateTo(cam.zoneScale() * 0.75, cam.center().x, cam.center().y)
  }

  function onKeyDown(e) {
    if (e.code === 'Space' && !isTyping(e.target)) {
      if (!spaceDown.value) spaceDown.value = true
      e.preventDefault() // 不讓頁面跟著捲動
    }
  }
  function onKeyUp(e) {
    if (e.code === 'Space') spaceDown.value = false
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
  })
  onUnmounted(() => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
  })

  return { onDown, onMove, onUp, onDblClick, onWheel, jumpZone, stepZone, toggleFollow }
}
