// ================================================================
//  重力跑者 — Canvas 2D 渲染（可替換：模擬核心完全不知道它的存在）
//
//  draw(frame) 每個 rAF 呼叫一次；位置用 prev/curr 兩個 tick 的狀態依 alpha 內插，
//  所以 90/120Hz 螢幕也順。尾跡、翻轉旋轉、死亡碎片都是純畫面效果（可以用 Math.random）。
//  純幾何簡約風：地板天花板＝帶光暈的線、障礙＝方塊與三角、角色＝各自造型與顏色。
// ================================================================
import { SOLID, SPIKE_UP, SPIKE_DOWN, SPIKE_LEFT, SPIKE_RIGHT } from '@gr-sim/index.mjs'
import { TILE, WORLD_H, HITBOX, FP, GR, traceShape, themeColors } from '../data/constants.js'
import { computeView } from './camera.js'

const TRAIL_LEN = 10
const R = HITBOX / 2 + 1.5 // 角色畫的半徑（比判定框略大一點，看起來不會太小）

function withAlpha(hex, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d')
  let cssW = 1
  let cssH = 1
  let dpr = 1
  let colors = themeColors()
  let fx = freshFx()
  let lastNow = 0

  function freshFx() {
    return { lastTick: -1, trails: [], angles: [], particles: [], pos: [] }
  }

  function resize(w, h) {
    dpr = Math.min(window.devicePixelRatio || 1, 2.5)
    cssW = Math.max(1, w)
    cssH = Math.max(1, h)
    canvas.width = Math.round(cssW * dpr)
    canvas.height = Math.round(cssH * dpr)
    colors = themeColors()
  }

  function reset() {
    fx = freshFx()
    colors = themeColors()
  }

  const lerp = (a, b, t) => a + (b - a) * t

  /**
   * @param {object} f
   * @param {object} f.sim       createSim 回傳值（讀 level 與目前 state）
   * @param {object} f.prev      上一 tick 的 { chaseX, chars:[{x,y,g,alive}] }
   * @param {number} f.alpha     0..1
   * @param {string} f.mode      'endless' | 'local'
   * @param {Array}  f.players   [{ shape, color(hex), trail, label }]
   * @param {number} f.now       performance.now()
   */
  function draw({ sim, prev, alpha, mode, players, now, announced = [] }) {
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0
    lastNow = now
    const state = sim.state
    const chaseX = lerp(prev.chaseX, state.chaseX, alpha) / FP
    const view = computeView(cssW, cssH, chaseX, mode)
    const { scale, left, width, oy } = view

    // 背景
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = colors.canvas
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -left * scale * dpr, oy * dpr)

    drawParallax(left, width)
    drawTiles(sim.level, left, width)
    if (mode === 'endless') drawChaseLine(chaseX, left)
    else drawEdgeDanger(left)

    // 角色位置（內插）
    const pos = state.chars.map((c, i) => {
      const p = prev.chars[i] ?? c
      const x = lerp(p.x, c.x, alpha) / FP + HITBOX / 2
      const y = lerp(p.y, c.y, alpha) / FP + HITBOX / 2
      return { x, y, c }
    })

    // 每個新 tick：記錄尾跡、偵測死亡
    if (state.tick !== fx.lastTick) {
      pos.forEach(({ x, y, c }, i) => {
        const trail = fx.trails[i] ?? (fx.trails[i] = [])
        if (c.alive) {
          trail.push({ x, y })
          if (trail.length > TRAIL_LEN) trail.shift()
        } else if (trail.length) {
          trail.shift()
        }
      })
      fx.lastTick = state.tick
    }

    // 疊放：先死的在下面、存活者依序號在上
    const order = pos.map((p, i) => i).sort((a, b) => {
      const ca = state.chars[a]
      const cb = state.chars[b]
      if (ca.alive !== cb.alive) return ca.alive - cb.alive
      if (!ca.alive) return ca.deathTick - cb.deathTick
      return a - b
    })
    for (const i of order) drawTrail(i, players[i])
    for (const i of order) {
      const { x, y, c } = pos[i]
      const target = c.g > 0 ? 0 : Math.PI
      const cur = fx.angles[i] ?? target
      // 翻轉動畫：約 120ms 轉到新方向
      fx.angles[i] = cur + (target - cur) * Math.min(1, dt * 18 || 1)
      // 同機：同一面起跑的兩人（0/2 地板、1/3 天花板）會完全重疊，名牌左右錯開、角色略透明
      const labelDx = mode === 'local' && players.length > 2 ? (i < 2 ? -10 : 10) : 0
      fx.pos[i] = { x, y, color: players[i]?.color ?? colors.ink }
      // 死亡要等頁面收到通知（同一幀）才消失並爆碎片
      if (c.alive || !announced[i]) drawChar(x, y, fx.angles[i], players[i], mode === 'local' ? players[i]?.label : '', c.g, labelDx, mode === 'local' ? 0.88 : 1)
    }
    drawParticles(dt)
    if (mode === 'local') drawOffscreen(pos, players, left, width)
    return view
  }

  function drawParallax(left, width) {
    const gap = 96
    const off = left * 0.5
    ctx.strokeStyle = withAlpha(colors.ink.startsWith('#') ? colors.ink : '#F5F5F4', 0.04)
    ctx.lineWidth = 1
    ctx.beginPath()
    const start = Math.floor(off / gap) * gap - off + left
    for (let x = start; x < left + width + gap; x += gap) {
      ctx.moveTo(x, TILE)
      ctx.lineTo(x, WORLD_H - TILE)
    }
    ctx.stroke()
  }

  function drawTiles(level, left, width) {
    const tx0 = Math.floor(left / TILE) - 1
    const tx1 = Math.ceil((left + width) / TILE) + 1
    const rows = GR.rows
    const fill = new Path2D()
    const edge = new Path2D()
    const spikes = new Path2D()
    const solid = (tx, ty) => level.tileAt(tx, ty) === SOLID
    for (let tx = tx0; tx <= tx1; tx++) {
      for (let ty = 0; ty < rows; ty++) {
        const code = level.tileAt(tx, ty)
        const x = tx * TILE
        const y = ty * TILE
        if (code === SOLID) {
          fill.rect(x, y, TILE, TILE)
          // 只描外露的邊
          if (ty > 0 && !solid(tx, ty - 1)) { edge.moveTo(x, y); edge.lineTo(x + TILE, y) }
          if (ty < rows - 1 && !solid(tx, ty + 1)) { edge.moveTo(x, y + TILE); edge.lineTo(x + TILE, y + TILE) }
          if (!solid(tx - 1, ty)) { edge.moveTo(x, y); edge.lineTo(x, y + TILE) }
          if (!solid(tx + 1, ty)) { edge.moveTo(x + TILE, y); edge.lineTo(x + TILE, y + TILE) }
        } else if (code >= SPIKE_UP) {
          const m = 3
          if (code === SPIKE_UP) { spikes.moveTo(x + m, y + TILE); spikes.lineTo(x + TILE / 2, y + m); spikes.lineTo(x + TILE - m, y + TILE) }
          else if (code === SPIKE_DOWN) { spikes.moveTo(x + m, y); spikes.lineTo(x + TILE / 2, y + TILE - m); spikes.lineTo(x + TILE - m, y) }
          else if (code === SPIKE_LEFT) { spikes.moveTo(x + TILE, y + m); spikes.lineTo(x + m, y + TILE / 2); spikes.lineTo(x + TILE, y + TILE - m) }
          else if (code === SPIKE_RIGHT) { spikes.moveTo(x, y + m); spikes.lineTo(x + TILE - m, y + TILE / 2); spikes.lineTo(x, y + TILE - m) }
          spikes.closePath()
        }
      }
    }
    ctx.fillStyle = colors.fill
    ctx.fill(fill)
    // 光暈：粗的淡線 + 細的亮線
    ctx.lineCap = 'round'
    ctx.strokeStyle = withAlpha(colors.brand, 0.18)
    ctx.lineWidth = 6
    ctx.stroke(edge)
    ctx.strokeStyle = colors.brand
    ctx.lineWidth = 2
    ctx.stroke(edge)
    ctx.fillStyle = colors.danger
    ctx.fill(spikes)
  }

  function drawChaseLine(x, left) {
    const g = ctx.createLinearGradient(left, 0, x, 0)
    g.addColorStop(0, withAlpha(colors.danger, 0.35))
    g.addColorStop(1, withAlpha(colors.danger, 0.05))
    ctx.fillStyle = g
    ctx.fillRect(left - 2, 0, x - left + 2, WORLD_H)
    ctx.strokeStyle = colors.danger
    ctx.lineWidth = 2
    ctx.setLineDash([8, 6])
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, WORLD_H)
    ctx.stroke()
    ctx.setLineDash([])
  }

  function drawEdgeDanger(left) {
    const g = ctx.createLinearGradient(left, 0, left + 28, 0)
    g.addColorStop(0, withAlpha(colors.danger, 0.4))
    g.addColorStop(1, withAlpha(colors.danger, 0))
    ctx.fillStyle = g
    ctx.fillRect(left, 0, 28, WORLD_H)
  }

  function drawTrail(i, p) {
    const trail = fx.trails[i]
    if (!trail || trail.length < 2 || !p) return
    const n = trail.length
    if (p.trail === 'line') {
      ctx.lineCap = 'round'
      for (let k = 1; k < n; k++) {
        ctx.strokeStyle = withAlpha(p.color, (k / n) * 0.5)
        ctx.lineWidth = (k / n) * R * 1.2
        ctx.beginPath()
        ctx.moveTo(trail[k - 1].x, trail[k - 1].y)
        ctx.lineTo(trail[k].x, trail[k].y)
        ctx.stroke()
      }
    } else if (p.trail === 'dots') {
      for (let k = 0; k < n - 1; k += 2) {
        ctx.fillStyle = withAlpha(p.color, (k / n) * 0.7)
        ctx.beginPath()
        ctx.arc(trail[k].x, trail[k].y, 1.5 + (k / n) * 3, 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (p.trail === 'ring') {
      ctx.lineWidth = 1.5
      for (let k = 0; k < n - 1; k += 3) {
        ctx.strokeStyle = withAlpha(p.color, (k / n) * 0.6)
        ctx.beginPath()
        ctx.arc(trail[k].x, trail[k].y, R * (1.2 - k / n * 0.6), 0, Math.PI * 2)
        ctx.stroke()
      }
    } else {
      for (let k = 0; k < n - 1; k++) {
        const t = trail[k]
        const s = 1 + (k / n) * 2.5
        ctx.fillStyle = withAlpha(p.color, (k / n) * 0.8)
        ctx.fillRect(t.x - s / 2 + ((k * 7) % 5) - 2, t.y - s / 2 + ((k * 11) % 7) - 3, s, s)
      }
    }
  }

  function drawChar(x, y, angle, p, label, g, labelDx = 0, alpha = 1) {
    if (!p) return
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(R, R)
    traceShape(ctx, p.shape)
    ctx.fillStyle = p.color
    ctx.shadowColor = withAlpha(p.color, 0.6)
    ctx.shadowBlur = 10
    ctx.fill()
    ctx.shadowBlur = 0
    // 臉：一小條，表示「腳」朝重力方向
    ctx.fillStyle = withAlpha(colors.canvas.startsWith('#') ? colors.canvas : '#0C0A09', 0.85)
    ctx.fillRect(-0.12, -0.35, 0.24, 0.24)
    ctx.restore()
    if (label) {
      ctx.font = '600 11px "Noto Sans TC", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = g > 0 ? 'bottom' : 'top'
      ctx.fillStyle = p.color
      ctx.fillText(label, x + labelDx, g > 0 ? y - R - 4 : y + R + 4)
    }
  }

  function spawnBurst(x, y, color) {
    for (let k = 0; k < 16; k++) {
      const a = Math.random() * Math.PI * 2
      const v = 60 + Math.random() * 160
      fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, max: 0.7, color, s: 2 + Math.random() * 3 })
    }
  }

  function drawParticles(dt) {
    if (!fx.particles.length) return
    for (const p of fx.particles) {
      p.life -= dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.96
      p.vy *= 0.96
      ctx.fillStyle = withAlpha(p.color, Math.max(0, p.life / p.max))
      ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s)
    }
    fx.particles = fx.particles.filter(p => p.life > 0)
  }

  // 跑到畫面右邊外的人：右緣畫箭頭
  function drawOffscreen(pos, players, left, width) {
    const right = left + width
    pos.forEach(({ y, x, c }, i) => {
      if (!c.alive || x < right - 4 || !players[i]) return
      const ay = Math.min(WORLD_H - 16, Math.max(16, y))
      ctx.fillStyle = players[i].color
      ctx.beginPath()
      ctx.moveTo(right - 4, ay)
      ctx.lineTo(right - 16, ay - 8)
      ctx.lineTo(right - 16, ay + 8)
      ctx.closePath()
      ctx.fill()
    })
  }

  /** 死亡確定時由頁面呼叫：在角色最後的位置爆碎片 */
  function burst(i) {
    const p = fx.pos[i]
    if (p) spawnBurst(p.x, p.y, p.color)
  }

  return { resize, reset, draw, burst, get size() { return { w: cssW, h: cssH } } }
}
