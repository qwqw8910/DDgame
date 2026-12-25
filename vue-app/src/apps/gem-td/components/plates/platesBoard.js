// 桌面：大小、座標換算、每一幀的繪製順序與放置預覽
import { KINDS, MAX_LEVEL, WALL, idx, inside, cellsAt, currentRoute } from '@gt-plates/index.mjs'
import { createPieces, preloadPieces } from './platesPieces.js'

const MIN_CELL = 20

export function createBoard(canvas, fx) {
  const g = canvas.getContext('2d')
  let map = null, c = 48, dpr = 1, cloth = null
  let top = 0.8, left = 0 // 桌面外留給蟻窩的空間（格）：直向在上方，橫向在左邊
  const pieces = createPieces(g, () => c, fx)
  preloadPieces()

  function setMap(next) {
    map = next
    top = map.wide ? 0.6 : 0.8
    left = map.wide ? 0.95 : 0
  }
  /** 依容器大小決定一格幾 px；回傳給介面擺放預告與分數用的尺寸 */
  function fit(width, height) {
    c = Math.max(MIN_CELL, Math.floor(Math.min(width / (map.cols + left), height / (map.rows + top + 0.1))))
    dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.round(c * (map.cols + left)), h = Math.round(c * (map.rows + top))
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`
    canvas.width = w * dpr; canvas.height = h * dpr
    paintCloth()
    return { cell: c, strip: top * c, left: left * c, tall: !map.wide }
  }
  // 紅白格桌布不會變，先畫好一張；直條、橫條各半透明，交會處自然變深
  function paintCloth() {
    cloth = document.createElement('canvas')
    cloth.width = canvas.width; cloth.height = canvas.height
    const q = cloth.getContext('2d'), x0 = left * c, y0 = top * c, w = map.cols * c, h = map.rows * c
    q.scale(dpr, dpr)
    q.fillStyle = '#FFFDFB'; q.beginPath(); q.roundRect(x0, y0, w, h, c * 0.25); q.fill()
    q.save(); q.clip(); q.fillStyle = 'rgba(232, 92, 125, 0.17)'
    for (let x = 0; x < map.cols; x += 2) q.fillRect(x0 + x * c, y0, c, h)
    for (let y = 0; y < map.rows; y += 2) q.fillRect(x0, y0 + y * c, w, c)
    q.restore()
    q.strokeStyle = '#4A2C2A'; q.lineWidth = 2.5; q.beginPath(); q.roundRect(x0 + 1.25, y0 + 1.25, w - 2.5, h - 2.5, c * 0.25); q.stroke()
  }

  /** 螢幕座標 → 格子座標（可有小數；格子中心是整數） */
  function toCell(px, py) {
    const r = canvas.getBoundingClientRect()
    return { x: (px - r.left) / c - left - 0.5, y: (py - r.top) / c - top - 0.5 }
  }
  /** 格子中心 → 螢幕座標 */
  function toScreen(x, y) {
    const r = canvas.getBoundingClientRect()
    return [r.left + (x + left + 0.5) * c, r.top + (y + top + 0.5) * c]
  }

  // held = { plate, x, y, res }：手上的盤子與檢查結果
  function preview({ plate, x, y, res }) {
    const k = KINDS[plate.kind], area = { cols: map.cols, top }
    if (res.merge) {
      const next = Math.min(MAX_LEVEL, res.merge.level + plate.level)
      pieces.glow(x, y, 0.62, 0.12)
      pieces.label(res.merge.level >= MAX_LEVEL ? '強化 +30%' : next === MAX_LEVEL ? '升到滿級' : `升到 ${next} 級`, x, y, '#B07800', area)
      return
    }
    pieces.range(x, y, k.range, k.color)
    cellsAt(plate, x, y).forEach(([a, b], n) => { if (n) pieces.cookie(a, b, { alpha: 0.85, bad: !res.ok }) })
    pieces.sprite(`towers/${plate.kind}`, x, y - 0.06, 0.8, { alpha: res.ok ? 0.95 : 0.5 })
    if (res.reason) pieces.label(res.reason, x, y, '#B8244A', area)
    else if (res.gain > 0) pieces.label(`路多 ${res.gain} 步`, x, y, '#1F8A4C', area)
  }

  /** now = 畫面時間（秒）；picked = 點選中的塔，顯示射程 */
  function draw(S, now, held, picked) {
    const { start, cake, enter } = map
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(cloth, 0, 0)
    const [ox, oy] = fx.offset()
    g.setTransform(dpr, 0, 0, dpr, (left + ox) * c * dpr, (top + oy) * c * dpr)
    const planned = held?.res.ok && held.res.route
    pieces.route(map, currentRoute(S), now, planned ? 'rgba(74, 44, 42, 0.14)' : 'rgba(214, 48, 90, 0.42)', 0.13)
    pieces.sprite('map/nest', start.x - enter[0] * 0.95, start.y - enter[1] * 0.95, 0.95)
    const bitten = Math.max(0, 1 - (now - fx.marks.bite) / 0.35)
    g.fillStyle = 'rgba(74, 44, 42, 0.2)'; pieces.oval(cake.x, cake.y + 0.4, 0.5, 0.14); g.fill()
    pieces.sprite('map/cake', cake.x, cake.y - 0.14, 1.22, { sx: 1 + bitten * 0.2, sy: 1 - bitten * 0.25 })
    for (let y = 0; y < map.rows; y++) for (let x = 0; x < map.cols; x++) if (S.grid[idx(map, x, y)] === WALL) pieces.cookie(x, y)
    if (planned) pieces.route(map, planned, now, 'rgba(31, 138, 76, 0.75)', 0.15)
    if (picked) pieces.range(picked.x, picked.y, picked.st?.range ?? KINDS[picked.kind].range, KINDS[picked.kind].color)
    for (const t of S.towers) {
      if (held?.plate.kind === t.kind) pieces.glow(t.x, t.y, 0.55, 0.07 + Math.sin(now * 7) * 0.025) // 可以疊的塔會發光
      pieces.tower(t, now)
    }
    for (const m of [...S.mobs].sort((a, b) => a.y - b.y)) pieces.mob(S, m, now)
    g.save(); g.translate(c / 2, c / 2); fx.draw(g, c); g.restore()
    if (held && inside(map, held.x, held.y)) preview(held)
  }
  return { setMap, fit, toCell, toScreen, draw, cell: () => c }
}
