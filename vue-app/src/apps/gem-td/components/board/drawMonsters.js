// 蟲子的繪製：一般／合作盤面（走路動畫、受擊閃白）與環形接力盤面（出生區顏色、簡化顯示），狀態記號與血條共用。
import { MONSTER_LOOK, monsterImage } from '../../data/gems.js'
import { BOARD_COLOR } from './boardShared.js'
import { FLASH_MS } from './juice.js'

export const hpColor = hp => (hp > 50 ? BOARD_COLOR.good : hp > 25 ? BOARD_COLOR.warn : BOARD_COLOR.danger)

function drawShadow(c, x, y, r) {
  c.fillStyle = 'rgba(74,44,42,0.22)'
  c.beginPath()
  c.ellipse(x, y + r * 0.8, r, r * 0.3, 0, 0, Math.PI * 2)
  c.fill()
}

function drawSlowRing(c, x, y, radius, lineWidth) {
  c.strokeStyle = '#2F7FD1'
  c.lineWidth = lineWidth
  c.beginPath()
  c.arc(x, y, radius, 0, Math.PI * 2)
  c.stroke()
}

function drawPoisonDot(c, x, y, r) {
  c.fillStyle = '#2E9E5B'
  c.beginPath()
  c.arc(x + r * 0.9, y - r * 0.9, r * 0.28, 0, Math.PI * 2)
  c.fill()
}

function drawTraitRing(c, catalog, flags, x, y, radius, lineWidth, dashOn, dashOff) {
  const traitId = flags >= 8 ? catalog?.traitIds.find((_, i) => flags & (8 << i)) : null
  if (!traitId) return
  c.strokeStyle = catalog.traits[traitId].color
  c.lineWidth = lineWidth
  c.setLineDash([dashOn, dashOff])
  c.beginPath()
  c.arc(x, y, radius, 0, Math.PI * 2)
  c.stroke()
  c.setLineDash([])
}

function drawHpBar(c, x, top, w, h, hp) {
  c.fillStyle = BOARD_COLOR.ink
  c.fillRect(x - w / 2, top, w, h)
  c.fillStyle = hpColor(hp)
  c.fillRect(x - w / 2, top, (w * hp) / 100, h)
}

// 走路動畫參數：period 越小越快；hop 彈跳高度（× 半徑）；sway 搖擺弧度；float 為飛行（漂浮不壓扁）；
// flip 為 false 表示圖片是正面、不需要依方向翻轉
const WALK = {
  normal: { period: 85, hop: 0.14, sway: 0.1, flip: true },
  armored: { period: 130, hop: 0.07, sway: 0.05, flip: true },
  fast: { period: 55, hop: 0.1, sway: 0.12, flip: true },
  swarm: { period: 75, hop: 0.1, sway: 0.08, flip: true },
  air: { period: 160, hop: 0.2, sway: 0.07, flip: true, float: true },
  boss: { period: 120, hop: 0.07, sway: 0.04, flip: true },
  titan: { period: 170, hop: 0.05, sway: 0.03, flip: false },
}

export function drawGridMonsters(ctx, tween, catalog, cell, now, imageOf, drawFlash, flashes, reducedMotion) {
  if (!tween.cur.size) return
  const t = tween.progress(now)
  const types = catalog?.monsters ?? []
  const { facing } = tween
  for (const [id, m] of tween.cur) {
    const pos = tween.pos(id, m, t)
    const cx = (pos.x + 0.5) * cell
    const cy = (pos.y + 0.5) * cell
    const type = types[m.type]?.id ?? 'normal'
    const look = MONSTER_LOOK[type]
    const r = cell * look.size

    drawShadow(ctx, cx, cy, r)

    const img = imageOf(monsterImage(type))
    if (img) {
      // 走路感：圖片頭朝左，往右走時水平翻轉，並依種類加上彈跳／漂浮與左右搖擺
      const gait = reducedMotion ? null : WALK[type]
      if (gait) {
        const prev = tween.prev.get(id)
        if (prev && Math.abs(m.x - prev.x) > 0.01) facing.set(id, m.x > prev.x)
        const phase = now / gait.period + (Number(id) || 0) * 1.7
        const hop = gait.float ? (Math.sin(phase) + 1) / 2 : Math.abs(Math.sin(phase))
        const squash = gait.float ? 0 : (1 - hop) * 0.05
        ctx.save()
        ctx.translate(cx, cy + r * 0.8)
        ctx.rotate(Math.sin(phase) * gait.sway)
        ctx.scale((gait.flip && facing.get(id) ? -1 : 1) * (1 + squash), 1 - squash)
        ctx.translate(0, -r * 0.8 - hop * r * gait.hop)
        ctx.drawImage(img, -r * 1.25, -r * 1.25, r * 2.5, r * 2.5)
        const left = (flashes.get(id) ?? 0) - now
        if (left > 0) drawFlash(ctx, img, -r * 1.25, -r * 1.25, r * 2.5, r * 2.5, 0.75 * (left / FLASH_MS))
        ctx.restore()
      } else {
        ctx.drawImage(img, cx - r * 1.25, cy - r * 1.25, r * 2.5, r * 2.5)
        const left = (flashes.get(id) ?? 0) - now
        if (left > 0) drawFlash(ctx, img, cx - r * 1.25, cy - r * 1.25, r * 2.5, r * 2.5, 0.75 * (left / FLASH_MS))
      }
    } else {
      ctx.fillStyle = look.color
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()
    }
    if (m.flags & 1) drawSlowRing(ctx, cx, cy, r * 1.15, Math.max(1, cell * 0.08))
    if (m.flags & 4) {
      // 暈眩：三顆星星繞著頭頂轉
      ctx.fillStyle = '#FFC21A'
      for (let k = 0; k < 3; k++) {
        const a = now / 220 + (k * Math.PI * 2) / 3
        const sx2 = cx + Math.cos(a) * r * 0.9
        const sy2 = cy - r * 1.35 + Math.sin(a) * r * 0.28
        ctx.beginPath()
        ctx.arc(sx2, sy2, Math.max(1.5, r * 0.22), 0, Math.PI * 2)
        ctx.fill()
      }
    }
    if (m.flags & 2) drawPoisonDot(ctx, cx, cy, r)
    drawTraitRing(ctx, catalog, m.flags, cx, cy, r * 1.32, Math.max(1, cell * 0.06), cell * 0.14, cell * 0.1)

    const h = Math.max(1.5, cell * 0.11)
    drawHpBar(ctx, cx, cy - r - h * 2.2, Math.max(cell * 0.8, r * 2), h, m.hp)
  }
}

// ── 環形接力：世界座標（一格 = 1）。cam 是 useRingCamera 的相機；ring = { imageOf, zoneColor, labelOf } ──
export function drawRingMonsters(ctx, tween, catalog, now, cam, ring) {
  const t = tween.progress(now)
  const types = catalog?.monsters ?? []
  const { scale } = cam
  const vw = cam.cw / scale
  const vh = cam.ch / scale
  const { facing } = tween
  for (const [id, m] of tween.cur) {
    const pos = tween.pos(id, m, t)
    if (pos.x < cam.x - 3 || pos.y < cam.y - 3 || pos.x > cam.x + vw + 3 || pos.y > cam.y + vh + 3) continue
    const type = types[m.type]?.id ?? 'normal'
    const look = MONSTER_LOOK[type]
    const r = look.size
    const color = ring.zoneColor(m.born)

    drawShadow(ctx, pos.x, pos.y, r)

    // 出生區的顏色底盤：整隻蟲「坐」在自己玩家的顏色上
    ctx.fillStyle = `${color}66`
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, r * 1.35, 0, Math.PI * 2)
    ctx.fill()

    // 出生區的顏色環；已傳給後援的蟲外面再加白色外框
    ctx.lineWidth = Math.max(2.5 / scale, r * 0.18)
    if (m.relieved) {
      ctx.strokeStyle = '#FFFFFF'
      ctx.lineWidth = Math.max(5.5 / scale, r * 0.36)
      ctx.beginPath()
      ctx.arc(pos.x, pos.y, r * 1.12, 0, Math.PI * 2)
      ctx.stroke()
      ctx.lineWidth = Math.max(2.5 / scale, r * 0.18)
    }
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, r * 1.12, 0, Math.PI * 2)
    ctx.stroke()

    const img = ring.imageOf(monsterImage(type))
    if (img) {
      const prev = tween.prev.get(id)
      if (prev && Math.abs(m.x - prev.x) > 0.01) facing.set(id, m.x > prev.x)
      ctx.save()
      ctx.translate(pos.x, pos.y)
      ctx.scale(facing.get(id) ? -1 : 1, 1)
      ctx.drawImage(img, -r * 1.25, -r * 1.25, r * 2.5, r * 2.5)
      ctx.restore()
    } else {
      ctx.fillStyle = look.color
      ctx.beginPath()
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    if (m.flags & 1) drawSlowRing(ctx, pos.x, pos.y, r * 1.3, Math.max(1.5 / scale, 0.08))
    if (m.flags & 2) drawPoisonDot(ctx, pos.x, pos.y, r)
    drawTraitRing(ctx, catalog, m.flags, pos.x, pos.y, r * 1.5, Math.max(1.5 / scale, 0.06), 0.28, 0.2)
    if (scale >= 9) drawOwnerTag(ctx, pos.x, pos.y + r * 1.55, scale, ring.labelOf(m.born), color, m.relieved)
    if (scale >= 14) {
      const h = Math.max(2 / scale, 0.11)
      drawHpBar(ctx, pos.x, pos.y - r - h * 2.4, Math.max(0.8, r * 2), h, m.hp)
    }
  }
}

// 蟲腳下的小標籤：P1、P2…，是哪一區出的蟲；已經漏到別區的加一個箭頭
function drawOwnerTag(ctx, x, y, scale, name, color, relieved) {
  const size = Math.max(11 / scale, 0.5)
  const label = `${name}${relieved ? ' →' : ''}`
  ctx.font = `800 ${size}px 'Noto Sans TC', sans-serif`
  const w = ctx.measureText(label).width + size * 0.8
  const h = size * 1.35
  ctx.fillStyle = color
  ctx.fillRect(x - w / 2, y, w, h)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x, y + h / 2 + size * 0.04)
}

// 簡化顯示：附近、同出生區的蟲合成一個帶數量的圓點
export function drawRingMonstersSimple(ctx, tween, now, scale, zoneColor) {
  const t = tween.progress(now)
  const cellSize = 7
  const buckets = new Map()
  for (const [id, m] of tween.cur) {
    const pos = tween.pos(id, m, t)
    const key = `${m.born}:${m.relieved}:${Math.floor(pos.x / cellSize)}:${Math.floor(pos.y / cellSize)}`
    const b = buckets.get(key)
    if (b) { b.x += pos.x; b.y += pos.y; b.n++ } else buckets.set(key, { x: pos.x, y: pos.y, n: 1, born: m.born, relieved: m.relieved })
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const b of buckets.values()) {
    const x = b.x / b.n
    const y = b.y / b.n
    const r = Math.min(20, 8 + Math.sqrt(b.n) * 2.6) / scale
    ctx.fillStyle = zoneColor(b.born)
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = (b.relieved ? 3 : 1.5) / scale
    ctx.strokeStyle = b.relieved ? '#FFFFFF' : 'rgba(255,255,255,0.7)'
    ctx.stroke()
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `800 ${Math.min(20, 9 + Math.sqrt(b.n) * 2.2) / scale}px 'Noto Sans TC', sans-serif`
    ctx.fillText(String(b.n), x, y + 1 / scale)
  }
}
