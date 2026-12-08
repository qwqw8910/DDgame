// 甜點塔、餅乾牆、射程、起終點與路徑點。cell 是一格的繪製單位（一般盤面是像素，環形盤面是 1 或離屏畫布像素）。
import { CAKE_IMAGE, CHECKPOINT_IMAGE, NEST_IMAGE, GEM_LOOK, gemScale, isSpecial, towerImage } from '../../data/gems.js'
import { BOARD_COLOR } from './boardShared.js'

// 甜點圖佔一格的比例
export const gemSize = (kind, level) => (isSpecial(kind) ? 1.2 : Math.min(1.15, gemScale(level) * 1.35))

export function drawGem(c, imageOf, kind, level, cx, cy, cell, alpha = 1) {
  const drawn = cell * gemSize(kind, level)
  const img = imageOf(towerImage(kind))
  c.globalAlpha = alpha
  if (img) {
    c.drawImage(img, cx - drawn / 2, cy - drawn / 2, drawn, drawn)
  } else {
    c.fillStyle = GEM_LOOK[kind]?.color ?? '#999'
    c.beginPath()
    c.arc(cx, cy, drawn / 2.4, 0, Math.PI * 2)
    c.fill()
  }
  c.globalAlpha = 1
}

// 左下角的等級圓章；(x, y) 是格子左上角。呼叫前 textAlign / textBaseline 要是置中
export function drawLevelBadge(c, x, y, cell, level) {
  const badge = cell * 0.2
  const bx = x + badge
  const by = y + cell - badge
  c.fillStyle = BOARD_COLOR.ink
  c.beginPath()
  c.arc(bx, by, badge, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#FFFFFF'
  c.font = `700 ${cell * 0.3}px 'Noto Sans TC', sans-serif`
  c.fillText(String(level), bx, by + cell * 0.01)
}

export function drawRange(c, catalog, kind, level, cx, cy, cell, color, lineWidth) {
  const stats = isSpecial(kind) ? catalog?.specials[kind]?.stats : catalog?.gems[kind]?.levels[level - 1]
  if (!stats) return
  c.beginPath()
  c.arc(cx, cy, stats.range * cell, 0, Math.PI * 2)
  c.fillStyle = `${color}14`
  c.fill()
  c.strokeStyle = `${color}99`
  c.lineWidth = lineWidth
  c.stroke()
}

// 餅乾牆：取代原版的石頭，程式畫的，不必另外載圖
const CHIPS = [[0.3, 0.32], [0.68, 0.42], [0.42, 0.7]]
export function drawCookie(c, x, y, cell) {
  const inset = cell * 0.05
  const size = cell - inset * 2
  c.fillStyle = BOARD_COLOR.cookieEdge
  c.fillRect(x + inset, y + inset, size, size)
  c.fillStyle = BOARD_COLOR.cookie
  c.fillRect(x + inset * 2, y + inset * 2, size - inset * 2, size - inset * 2)
  c.fillStyle = BOARD_COLOR.chip
  for (const [dx, dy] of CHIPS) c.fillRect(x + cell * dx - cell * 0.05, y + cell * dy - cell * 0.05, cell * 0.1, cell * 0.1)
}

function drawEndpoint(c, imageOf, pt, url, fallback, cell) {
  const img = imageOf(url)
  const cx = (pt.x + 0.5) * cell
  const cy = (pt.y + 0.5) * cell
  if (img) {
    const d = cell * 1.25
    c.drawImage(img, cx - d / 2, cy - d / 2, d, d)
  } else {
    c.beginPath()
    c.arc(cx, cy, cell * 0.5, 0, Math.PI * 2)
    c.fillStyle = fallback
    c.fill()
  }
}

// 起點、終點與編號路徑點（結束後 textAlign / textBaseline 維持置中）
export function drawStops(c, imageOf, board, cell) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  drawEndpoint(c, imageOf, board.start, NEST_IMAGE, '#2E9E5B', cell)
  drawEndpoint(c, imageOf, board.end, CAKE_IMAGE, '#E8541E', cell)
  for (let i = 0; i < board.checkpoints.length; i++) {
    const p = board.checkpoints[i]
    const label = String(i + 1)
    const cx = (p.x + 0.5) * cell
    const cy = (p.y + 0.5) * cell
    const candy = imageOf(CHECKPOINT_IMAGE)
    if (candy) {
      c.drawImage(candy, cx - cell * 0.55, cy - cell * 0.55, cell * 1.1, cell * 1.1)
    } else {
      c.beginPath()
      c.arc(cx, cy, cell * 0.5, 0, Math.PI * 2)
      c.fillStyle = BOARD_COLOR.path
      c.fill()
    }
    c.fillStyle = '#FFFFFF'
    c.strokeStyle = '#7A1530'
    c.lineWidth = Math.max(2, cell * 0.12)
    c.lineJoin = 'round'
    c.font = `700 ${cell * 0.62}px 'Noto Sans TC', sans-serif`
    c.strokeText(label, cx, cy + cell * 0.04)
    c.fillText(label, cx, cy + cell * 0.04)
  }
}
