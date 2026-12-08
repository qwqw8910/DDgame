// 特效：射擊線（兩種盤面共用），以及環形接力的退場光圈、扣血與漏怪傳送。
import { GEM_LOOK } from '../../data/gems.js'
import { BOARD_COLOR } from './boardShared.js'

const SHOT_MS = 170
const FX_MS = 750
const GHOST_MS = 320

// shot.tower 的 (x, y) 是格子左上角；offset 是怪物座標到格子中心的位移（一般盤面 0.5，環形盤面的怪物已是中心座標）
export function drawShots(c, shots, tween, now, cell, offset, lineWidth, isVisible) {
  const t = tween.progress(now)
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i]
    const age = now - shot.born
    const target = tween.cur.get(shot.monsterId)
    if (age > SHOT_MS || !target) {
      shots.splice(i, 1)
      continue
    }
    const pos = tween.pos(shot.monsterId, target, t)
    const x0 = (shot.tower.x + 0.5) * cell
    const y0 = (shot.tower.y + 0.5) * cell
    const x1 = (pos.x + offset) * cell
    const y1 = (pos.y + offset) * cell
    if (isVisible && !isVisible(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1))) continue // 畫面外的射擊不畫
    c.globalAlpha = 1 - age / SHOT_MS
    c.strokeStyle = GEM_LOOK[shot.tower.kind]?.color ?? BOARD_COLOR.ink
    c.lineWidth = lineWidth
    c.beginPath()
    c.moveTo(x0, y0)
    c.lineTo(x1, y1)
    c.stroke()
    c.globalAlpha = 1
  }
}

export function drawRingGhosts(c, ghosts, now, scale, zoneColor) {
  for (let i = ghosts.length - 1; i >= 0; i--) {
    const g = ghosts[i]
    const k = (now - g.born) / GHOST_MS
    if (k >= 1) { ghosts.splice(i, 1); continue }
    c.globalAlpha = 1 - k
    c.strokeStyle = zoneColor(g.from)
    c.lineWidth = Math.max(2 / scale, 0.12)
    c.beginPath()
    c.arc(g.x, g.y, 0.3 + k * 0.9, 0, Math.PI * 2)
    c.stroke()
    c.globalAlpha = 1
  }
}

// 傳給後援：出口閃箭頭；扣血：出口閃紅並跳「−N」
export function drawRingFx(c, fx, l, board, now, scale, zoneColor) {
  if (!board) return
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]
    const k = (now - f.born) / FX_MS
    if (k >= 1) { fx.splice(i, 1); continue }
    const o = l.zones[f.zone]?.origin
    if (!o) { fx.splice(i, 1); continue }
    const ex = o.x + board.end.x + 0.5
    const ey = o.y + board.end.y + 0.5
    if (f.kind === 0) {
      drawTeleport(c, l, f, k, ex, ey, scale, zoneColor)
    } else {
      c.globalAlpha = (1 - k) * 0.6
      c.fillStyle = '#E02A3F'
      c.beginPath()
      c.arc(ex, ey, Math.max(14 / scale, 1.2) * (0.6 + k), 0, Math.PI * 2)
      c.fill()
      c.globalAlpha = 1 - k * k
      const size = Math.max(20 / scale, 1.4)
      c.font = `800 ${size}px 'Noto Sans TC', sans-serif`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineWidth = size * 0.2
      c.strokeStyle = BOARD_COLOR.ink
      c.lineJoin = 'round'
      c.strokeText(f.text, ex, ey - k * size * 1.6)
      c.fillStyle = '#FF8896'
      c.fillText(f.text, ex, ey - k * size * 1.6)
    }
    c.globalAlpha = 1
  }
}

// 漏怪傳送：出口 → 下一區入口的弧線，箭頭沿線飛過去，入口綻開一圈該區顏色的光
function drawTeleport(c, l, f, k, ex, ey, scale, zoneColor) {
  const conv = l.conveyors[f.zone]
  if (!conv) return
  const [tx, ty] = conv.points[1]
  const color = zoneColor(f.zone)
  const dist = Math.hypot(tx - ex, ty - ey)
  const cx = (ex + tx) / 2
  const cy = Math.min(ey, ty) - Math.max(6, dist * 0.18)
  const at = (u) => ({
    x: (1 - u) * (1 - u) * ex + 2 * (1 - u) * u * cx + u * u * tx,
    y: (1 - u) * (1 - u) * ey + 2 * (1 - u) * u * cy + u * u * ty,
  })
  const e = Math.min(1, k * 1.6)
  c.save()
  c.globalAlpha = Math.min(1, (1 - k) * 1.4)
  c.lineCap = 'round'
  c.setLineDash([Math.max(9 / scale, 0.9), Math.max(7 / scale, 0.7)])
  c.strokeStyle = '#FFFFFF'
  c.lineWidth = Math.max(6 / scale, 0.45)
  c.beginPath()
  c.moveTo(ex, ey)
  c.quadraticCurveTo(cx, cy, at(e).x, at(e).y)
  c.stroke()
  c.strokeStyle = color
  c.lineWidth = Math.max(3.5 / scale, 0.26)
  c.stroke()
  c.setLineDash([])
  // 飛行的箭頭
  const a = at(e)
  const b = at(Math.min(1, e + 0.02))
  c.translate(a.x, a.y)
  c.rotate(Math.atan2(b.y - a.y, b.x - a.x))
  const s = Math.max(11 / scale, 1)
  c.fillStyle = color
  c.strokeStyle = '#FFFFFF'
  c.lineWidth = Math.max(1.5 / scale, 0.1)
  c.beginPath()
  c.moveTo(s, 0)
  c.lineTo(-s * 0.6, s * 0.8)
  c.lineTo(-s * 0.2, 0)
  c.lineTo(-s * 0.6, -s * 0.8)
  c.closePath()
  c.fill()
  c.stroke()
  c.restore()
  // 入口光圈
  if (k > 0.35) {
    const kk = (k - 0.35) / 0.65
    c.globalAlpha = (1 - kk) * 0.8
    c.strokeStyle = color
    c.lineWidth = Math.max(3 / scale, 0.2)
    c.beginPath()
    c.arc(tx, ty, Math.max(8 / scale, 0.8) + kk * Math.max(20 / scale, 1.8), 0, Math.PI * 2)
    c.stroke()
    c.globalAlpha = 1
  }
}
