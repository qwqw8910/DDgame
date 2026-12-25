// 桌上的每一樣東西怎麼畫：圖片、餅乾牆、甜點塔、蟲子、路線、標籤
import { KINDS, MOBS, EVOLVED } from '@gt-plates/index.mjs'
import { plateImage } from '../../data/plates.js'

const FONT = 'Huninn, "Noto Sans TC", sans-serif'
const INK = '#4A2C2A'
const images = {}
function img(path) {
  if (!images[path]) { images[path] = new Image(); images[path].src = plateImage(path) }
  return images[path]
}
/** 進場先載入，第一次出現才不會空一格 */
export function preloadPieces() {
  for (const [k, v] of Object.entries(KINDS)) { img(`towers/${k}`); img(`towers/${v.evo}`) }
  for (const m of Object.keys(MOBS)) img(`monsters/${m}`)
  img('map/nest'); img('map/cake')
}

/** @param {CanvasRenderingContext2D} g @param {() => number} cell 一格幾 px */
export function createPieces(g, cell, fx) {
  const oval = (x, y, w, h) => { const c = cell(); g.beginPath(); g.ellipse((x + 0.5) * c, (y + 0.5) * c, w * c, h * c, 0, 0, 6.29) }
  const circle = (x, y, r) => { const c = cell(); g.beginPath(); g.arc((x + 0.5) * c, (y + 0.5) * c, r * c, 0, 6.29) }

  function sprite(path, x, y, size, { sx = 1, sy = 1, rot = 0, alpha = 1 } = {}) {
    const im = img(path), c = cell()
    if (!im.complete || !im.naturalWidth) return
    const s = size * c, k = Math.min(s / im.naturalWidth, s / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k
    g.save(); g.globalAlpha *= alpha; g.translate((x + 0.5) * c, (y + 0.5) * c + s / 2); g.rotate(rot); g.scale(sx, sy)
    g.drawImage(im, -w / 2, -h, w, h); g.restore()
  }
  function cookie(x, y, { alpha = 1, bad = false } = {}) {
    const c = cell(), p = c * 0.05, s = c - p * 2, X = x * c + p, Y = y * c + p, r = c * 0.2
    const [edge, body, face] = bad ? ['#8E2A3C', '#F2899B', '#F7AEBA'] : ['#8F5524', '#E2A35A', '#EFBE7C']
    const slab = (color, a, b, w, h, q) => { g.fillStyle = color; g.beginPath(); g.roundRect(a, b, w, h, q); g.fill() }
    g.save(); g.globalAlpha = alpha
    slab(edge, X, Y + c * 0.07, s, s, r)
    slab(body, X, Y, s, s - c * 0.04, r)
    slab(face, X + s * 0.1, Y + s * 0.08, s * 0.8, s * 0.74, r * 0.7)
    g.fillStyle = edge
    for (const [a, b] of [[0.32, 0.3], [0.68, 0.3], [0.5, 0.46], [0.32, 0.63], [0.68, 0.63]]) { g.beginPath(); g.arc(X + s * a, Y + s * b, c * 0.035, 0, 6.29); g.fill() }
    g.restore()
  }
  // 等級：1～3 級是金色圓點，變身是星星，強化寫 +N
  function rank(t) {
    const c = cell(), evo = t.level === EVOLVED
    const label = evo ? `★${t.plus ? `+${t.plus}` : ''}` : t.plus ? `+${t.plus}` : ''
    if (label) {
      g.font = `900 ${c * 0.24}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.lineWidth = c * 0.08; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.fillStyle = evo ? '#D6305A' : INK
      g.strokeText(label, (t.x + 0.5) * c, (t.y + 0.9) * c); g.fillText(label, (t.x + 0.5) * c, (t.y + 0.9) * c)
      return
    }
    for (let i = 0; i < t.level; i++) {
      circle(t.x + (i - (t.level - 1) / 2) * 0.2, t.y + 0.41, 0.075)
      g.fillStyle = '#F2B632'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = INK; g.stroke()
    }
  }
  function tower(t, now) {
    const c = cell(), { color, evo } = KINDS[t.kind]
    const pop = Math.max(0, 1 - (now - (fx.marks.pop.get(t.id) ?? -9)) / 0.16)
    const born = Math.min(1, (now - (fx.marks.born.get(t.id) ?? -9)) / 0.3)
    const bounce = born < 1 ? 1 + Math.sin(born * 3.14) * 0.35 : 1
    if (t.level === EVOLVED) { // 變身塔：底下旋轉的光
      g.save(); g.translate((t.x + 0.5) * c, (t.y + 0.5) * c); g.rotate(fx.calm ? 0 : now * 0.7)
      g.fillStyle = `${color}55`
      for (let i = 0; i < 8; i++) { g.rotate(0.785); g.beginPath(); g.moveTo(0, 0); g.lineTo(-c * 0.13, -c * 0.62); g.lineTo(c * 0.13, -c * 0.62); g.fill() }
      g.restore()
    }
    g.fillStyle = 'rgba(74, 44, 42, 0.18)'; oval(t.x, t.y + 0.32, 0.36, 0.13); g.fill()
    g.fillStyle = '#fff'; g.strokeStyle = color; g.lineWidth = c * 0.05; oval(t.x, t.y + 0.28, 0.38, 0.14); g.fill(); g.stroke()
    const size = [0.72, 0.84, 0.96, 1.18][t.level - 1]
    const idle = t.kind === 'O' && !fx.calm ? Math.sin(now * 3 + t.id) * 0.03 : 0
    sprite(`towers/${t.level === EVOLVED ? evo : t.kind}`, t.x, t.y - 0.06 - (size - 0.8) * 0.2, size, { sx: (1 + pop * 0.16 + idle) * bounce, sy: (1 - pop * 0.18 - idle) * bounce })
    rank(t)
  }
  function mob(S, m, now) {
    const c = cell(), { size, speed } = MOBS[m.type], frozen = S.time < S.freezeUntil, slowed = S.time < m.slowUntil
    const walk = frozen || fx.calm ? 0 : Math.sin(S.time * speed * 7 + m.wob)
    const lift = m.flying ? 0.28 + Math.sin(S.time * 5 + m.wob) * 0.05 : Math.abs(walk) * 0.06
    const flash = now - (fx.marks.hit.get(m.id) ?? -9) < 0.07
    g.fillStyle = 'rgba(74, 44, 42, 0.2)'; oval(m.x, m.y + size * 0.42, size * 0.36, size * 0.12); g.fill()
    sprite(`monsters/${m.type}`, m.x, m.y - lift, size, { rot: walk * 0.09, sx: (m.dir[0] < 0 ? -1 : 1) * (flash ? 1.14 : 1), sy: flash ? 0.86 : 1 })
    if (frozen || slowed) { g.fillStyle = frozen ? 'rgba(150, 215, 255, 0.6)' : 'rgba(90, 150, 235, 0.3)'; circle(m.x, m.y - lift, size * 0.48); g.fill() }
    if (m.hp >= m.maxHp && !m.boss) return
    const w = (m.boss ? 1.1 : 0.62) * c, h = m.boss ? 7 : 4, X = (m.x + 0.5) * c - w / 2, Y = (m.y + 0.5 - lift - size * 0.62) * c
    const k = Math.max(0, m.hp / m.maxHp)
    g.fillStyle = INK; g.beginPath(); g.roundRect(X - 1.5, Y - 1.5, w + 3, h + 3, 4); g.fill()
    g.fillStyle = k > 0.5 ? '#3CCB72' : k > 0.25 ? '#F2B233' : '#F0506E'; g.beginPath(); g.roundRect(X, Y, Math.max(2, w * k), h, 3); g.fill()
  }
  /** 蟲子會走的路：往蛋糕流動的虛線 */
  function route(map, cells, now, color, width) {
    const c = cell(), { start, enter } = map
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = color; g.lineWidth = c * width
    g.setLineDash([0.01, c * 0.33]); g.lineDashOffset = fx.calm ? 0 : -now * c * 0.9
    g.beginPath(); g.moveTo((start.x + 0.5 - enter[0] * 0.8) * c, (start.y + 0.5 - enter[1] * 0.8) * c)
    for (const [x, y] of cells) g.lineTo((x + 0.5) * c, (y + 0.5) * c)
    g.stroke(); g.restore()
  }
  /** 膠囊標籤；top = 桌面上方還有幾格可以用，不會畫出畫面 */
  function label(str, x, y, bg, { cols, top }) {
    const c = cell()
    g.font = `900 ${Math.max(14, c * 0.32)}px ${FONT}`
    const w = g.measureText(str).width + 18, h = Math.max(24, c * 0.52)
    const X = Math.max(w / 2 + 2, Math.min(cols * c - w / 2 - 2, (x + 0.5) * c)), Y = Math.max(-top * c + h / 2, (y - 0.75) * c)
    g.fillStyle = bg; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.roundRect(X - w / 2, Y - h / 2, w, h, h / 2); g.fill(); g.stroke()
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(str, X, Y + 1)
  }
  function range(x, y, r, color) { g.fillStyle = `${color}22`; g.strokeStyle = `${color}99`; g.lineWidth = 2; circle(x, y, r); g.fill(); g.stroke() }
  function glow(x, y, r, width) { g.strokeStyle = '#F2B632'; g.lineWidth = cell() * width; circle(x, y, r); g.stroke() }

  return { sprite, cookie, tower, mob, route, label, range, glow, oval }
}
