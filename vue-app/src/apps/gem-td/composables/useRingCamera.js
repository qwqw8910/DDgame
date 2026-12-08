// 環形接力的相機：世界座標以「格」為單位（環心是原點），相機 = 縮放 + 平移。
// 回傳的物件是一般物件（不是響應式），繪圖每幀直接讀 scale / x / y / cw / ch。
// 浮動版面：地圖鋪滿整個舞台，面板浮在四周。insets 是被面板蓋住的邊，取景與置中都以「沒被蓋住的那塊」為準。
export function useRingCamera({ layout, follow, uiInset, reducedMotion, invalidate }) {
  let insets = { l: 0, r: 0, t: 0, b: 0 }
  let lastCam = ''
  let lastCamAt = 0

  const freeW = () => Math.max(120, cam.cw - insets.l - insets.r)
  const freeH = () => Math.max(120, cam.ch - insets.t - insets.b)
  const freeX = () => insets.l + freeW() / 2 // 沒被蓋住那塊的中心（畫面像素）
  const freeY = () => insets.t + freeH() / 2
  const center = () => ({ x: cam.x + freeX() / cam.scale, y: cam.y + freeY() / cam.scale })
  const zoneScale = () => Math.min(freeW(), freeH()) / (layout()?.size ?? 25) // 縮放 1.0 的 scale
  const zoomLevel = () => cam.scale / zoneScale()
  const maxScale = () => zoneScale() * 2.2
  const minScale = () => fitScale() * 0.75
  const limit = s => Math.min(maxScale(), Math.max(minScale(), s))

  function measureInsets(wrap) {
    insets = { l: 0, r: 0, t: 0, b: 0 }
    const game = wrap?.closest('.gt-game')
    const rail = game?.querySelector('.gt-rail')
    const side = game?.querySelector('.gt-side')
    const tray = game?.querySelector('.gt-tray')
    if (!game || !rail || !side || getComputedStyle(rail).position !== 'absolute') { uiInset.value = { ...insets }; return }
    const g = game.getBoundingClientRect()
    insets.l = rail.getBoundingClientRect().right - g.left + 14
    insets.r = g.right - side.getBoundingClientRect().left + 14
    insets.t = 14
    if (tray && getComputedStyle(tray).display !== 'none') insets.b = g.bottom - tray.getBoundingClientRect().top + 14
    uiInset.value = { ...insets }
  }

  function fitScale() {
    const b = layout()?.bounds
    if (!b || !cam.cw) return 8
    return Math.min(freeW() / (b.maxX - b.minX), freeH() / (b.maxY - b.minY))
  }

  function setCamera(nextScale, centerX, centerY) {
    cam.scale = limit(nextScale)
    cam.x = centerX - freeX() / cam.scale
    cam.y = centerY - freeY() / cam.scale
    clamp()
    invalidate()
  }

  // 至少留 1/5 的範圍在畫面內，避免拖到找不到
  function clamp() {
    const b = layout()?.bounds
    if (!b) return
    const vw = cam.cw / cam.scale
    const vh = cam.ch / cam.scale
    cam.x = Math.min(b.maxX - vw * 0.2, Math.max(b.minX - vw * 0.8, cam.x))
    cam.y = Math.min(b.maxY - vh * 0.2, Math.max(b.minY - vh * 0.8, cam.y))
  }

  function animateTo(nextScale, centerX, centerY, ms = 450) {
    const target = limit(nextScale)
    if (reducedMotion) { setCamera(target, centerX, centerY); return }
    cam.anim = {
      t0: performance.now(), ms,
      from: { s: cam.scale, x: center().x, y: center().y },
      to: { s: target, x: centerX, y: centerY },
    }
    invalidate()
  }

  function fit(smooth = false) {
    const b = layout()?.bounds
    if (!b) return
    const cx = (b.minX + b.maxX) / 2
    const cy = (b.minY + b.maxY) / 2
    if (smooth) animateTo(fitScale(), cx, cy)
    else setCamera(fitScale(), cx, cy)
  }

  function focusZone(i, smooth = true) {
    const z = layout()?.zones[i]
    if (!z) return
    const s = zoneScale() * 0.92
    if (smooth) animateTo(s, z.cx, z.cy)
    else setCamera(s, z.cx, z.cy)
  }

  // 以畫面上的 (px, py) 為中心縮放
  function zoomAt(factor, px, py) {
    cam.anim = null
    follow.value = false
    const wx = cam.x + px / cam.scale
    const wy = cam.y + py / cam.scale
    const next = limit(cam.scale * factor)
    cam.x = wx - px / next
    cam.y = wy - py / next
    cam.scale = next
    clamp()
    invalidate()
  }
  const zoomBy = factor => zoomAt(factor, freeX(), freeY())

  function stepAnim(now) {
    const anim = cam.anim
    if (!anim) return
    const k = Math.min(1, (now - anim.t0) / anim.ms)
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
    cam.scale = anim.from.s + (anim.to.s - anim.from.s) * e
    const cx = anim.from.x + (anim.to.x - anim.from.x) * e
    const cy = anim.from.y + (anim.to.y - anim.from.y) * e
    cam.x = cx - freeX() / cam.scale
    cam.y = cy - freeY() / cam.scale
    if (k >= 1) cam.anim = null
  }

  // 每幀往目標靠近一步（鏡頭跟著首領）
  function followToward(target) {
    const { x: cx, y: cy } = center()
    const want = zoneScale() * 0.75
    if (cam.scale < want * 0.97) cam.scale = Math.min(want, cam.scale * 1.04)
    cam.x += (target.x - cx) * 0.14
    cam.y += (target.y - cy) * 0.14
    clamp()
  }

  // 目前沒被面板蓋住的世界範圍；最多每 90ms 一次、有變化才回傳，否則 null
  function changedViewport(now) {
    if (now - lastCamAt < 90) return null
    const { x, y, scale } = cam
    const key = [x, y, cam.cw / scale, cam.ch / scale].map(v => v.toFixed(1)).join(',')
    if (key === lastCam) return null
    lastCam = key
    lastCamAt = now
    return { x: x + insets.l / scale, y: y + insets.t / scale, w: freeW() / scale, h: freeH() / scale }
  }

  // 矩形（世界座標）是否有一部分在畫面內
  const visible = (x0, y0, x1, y1) => x1 >= cam.x && x0 <= cam.x + cam.cw / cam.scale && y1 >= cam.y && y0 <= cam.y + cam.ch / cam.scale

  const worldOf = ({ x, y }) => ({ x: cam.x + x / cam.scale, y: cam.y + y / cam.scale })

  const cam = {
    scale: 8, // 每格幾個畫面像素
    x: 0, // 畫面左上角的世界座標
    y: 0,
    cw: 0, // 畫布大小（CSS px）
    ch: 0,
    anim: null,
    center, zoneScale, zoomLevel, measureInsets, setCamera, clamp, animateTo, fit, focusZone,
    zoomAt, zoomBy, stepAnim, followToward, changedViewport, visible, worldOf,
  }
  return cam
}
