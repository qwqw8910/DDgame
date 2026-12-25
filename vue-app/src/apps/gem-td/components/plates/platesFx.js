// 擺盤模式的手感：粒子、飄字、光圈、震動、頓幀。只管畫面，不影響規則
const FONT = 'Huninn, "Noto Sans TC", sans-serif'

export function createFx() {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const parts = [], texts = [], bolts = [], rings = []
  let shake = 0, hold = 0
  // 誰在什麼時候剛出生、開火、被打到、蛋糕被咬（畫面時間，秒）；draw 用來算彈跳
  const marks = { born: new Map(), pop: new Map(), hit: new Map(), bite: -9 }

  function burst(x, y, color, count = 10, power = 3) {
    let n = calm ? Math.ceil(count / 4) : count
    if (parts.length > 420) n = Math.min(n, 3)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = power * (0.35 + Math.random())
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.6, r: 0.04 + Math.random() * 0.07, life: 0.45 + Math.random() * 0.35, t: 0, color, spin: Math.random() * 6 })
    }
  }
  function text(x, y, str, { life = 0.7, size = 0.34, color = '#4A2C2A', rise = 0.9 } = {}) {
    if (texts.length < 60) texts.push({ x, y, str, t: 0, life, size, color, rise })
  }
  const bolt = (x0, y0, x1, y1, color, r) => bolts.push({ x0, y0, x1, y1, color, r, t: 0, life: 0.1 })
  const ring = (x, y, color, to, life = 0.35, fill = false) => rings.push({ x, y, color, to, life, t: 0, fill })
  const kick = (v) => { if (!calm) shake = Math.min(0.32, Math.max(shake, v)) }
  const freezeFrame = (s) => { if (!calm) hold = Math.max(hold, s) }

  /** 回傳這一幀遊戲該前進多少時間（頓幀時為 0） */
  function tick(dt) {
    shake = Math.max(0, shake - dt * 0.9)
    const frozen = hold > 0
    hold = Math.max(0, hold - dt)
    for (const list of [parts, texts, bolts, rings]) {
      for (let i = list.length - 1; i >= 0; i--) if ((list[i].t += dt) >= list[i].life) list.splice(i, 1)
    }
    for (const p of parts) { p.vy += 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt }
    return frozen ? 0 : dt
  }
  const offset = () => (shake ? [(Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake] : [0, 0])

  /** g 的原點在 (0, 0) 格的中心；c = 一格幾 px */
  function draw(g, c) {
    for (const r of rings) {
      const k = r.t / r.life, e = 1 - (1 - k) ** 3
      g.globalAlpha = (1 - k) * (r.fill ? 0.35 : 0.9)
      g.beginPath(); g.arc(r.x * c, r.y * c, r.to * c * e, 0, 6.29)
      if (r.fill) { g.fillStyle = r.color; g.fill() } else { g.strokeStyle = r.color; g.lineWidth = c * 0.09 * (1 - k) + 1; g.stroke() }
    }
    for (const b of bolts) {
      const k = b.t / b.life, tail = Math.max(0, k - 0.4)
      const at = q => [(b.x0 + (b.x1 - b.x0) * q) * c, (b.y0 + (b.y1 - b.y0) * q) * c]
      g.globalAlpha = 0.5; g.strokeStyle = b.color; g.lineCap = 'round'; g.lineWidth = b.r * c * 1.3
      g.beginPath(); g.moveTo(...at(tail)); g.lineTo(...at(k)); g.stroke()
      g.globalAlpha = 1; g.fillStyle = b.color; g.strokeStyle = '#fff'; g.lineWidth = 1.5
      g.beginPath(); g.arc(...at(k), b.r * c, 0, 6.29); g.fill(); g.stroke()
    }
    for (const p of parts) {
      const s = p.r * c * 2
      g.globalAlpha = Math.min(1, (1 - p.t / p.life) * 2)
      g.fillStyle = p.color
      g.save(); g.translate(p.x * c, p.y * c); g.rotate(p.spin + p.t * 6); g.fillRect(-s / 2, -s / 2, s, s * 0.8); g.restore()
    }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'
    for (const t of texts) {
      const k = t.t / t.life, pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.55 : 1.15 - Math.min(0.15, k - 0.15)
      const y = (t.y - t.rise * (1 - (1 - k) ** 2)) * c
      g.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1
      g.font = `900 ${t.size * c * pop}px ${FONT}`
      g.lineWidth = c * 0.09; g.strokeStyle = '#fff'; g.fillStyle = t.color
      g.strokeText(t.str, t.x * c, y); g.fillText(t.str, t.x * c, y)
    }
    g.globalAlpha = 1
  }
  function clear() {
    for (const list of [parts, texts, bolts, rings]) list.length = 0
    for (const m of [marks.born, marks.pop, marks.hit]) m.clear()
    marks.bite = -9
    shake = hold = 0
  }
  return { calm, marks, burst, text, bolt, ring, kick, freezeFrame, tick, offset, draw, clear }
}
