// ================================================================
//  重力跑者 — 前端常數（讀 @protocol/gravity-run.json，與模擬核心同一份）
//  角色造型、顏色、本機存檔（最高分、角色選擇、同機設定）
// ================================================================
import GR from '@protocol/gravity-run.json'
import CHUNKS from '@protocol/gravity-run-chunks.json'

export { GR, CHUNKS }

export const TICK_MS = 1000 / GR.tickRate
export const FP = GR.fp
export const TILE = GR.tile
export const WORLD_H = GR.rows * GR.tile // 邏輯座標高度（像素）
export const HITBOX = GR.physics.hitbox / GR.fp

export const CHARACTERS = GR.characters
export const COLORS = GR.colors
export const LOCAL = GR.local

export const characterById = id => CHARACTERS.find(c => c.id === id) ?? CHARACTERS[0]
export const colorById = id => COLORS.find(c => c.id === id) ?? COLORS[0]

// 讀主題色票（canvas 不能直接吃 CSS 變數）；讀不到就用 JSON 裡的備用色
export function resolveColor(colorId) {
  const c = colorById(colorId)
  if (typeof document === 'undefined') return c.hex
  const v = getComputedStyle(document.documentElement).getPropertyValue(c.token).trim()
  return v || c.hex
}

export function themeColors() {
  const css = typeof document === 'undefined' ? null : getComputedStyle(document.documentElement)
  const read = (name, fallback) => (css?.getPropertyValue(name).trim() || fallback)
  return {
    canvas: read('--color-canvas', '#0C0A09'),
    raised: read('--color-raised', '#1C1917'),
    fill: read('--color-fill', '#292524'),
    hairline: read('--color-hairline', '#2E2A27'),
    ink: read('--color-ink', '#F5F5F4'),
    muted: read('--color-ink-muted', '#A8A29E'),
    faint: read('--color-ink-faint', '#938C87'),
    brand: read('--color-brand', '#FB7185'),
    danger: read('--color-danger-ink', '#F87171'),
    warning: read('--color-warning-ink', '#FBBF24'),
  }
}

// ── 造型：單位座標（-1..1），canvas 與 SVG 共用 ────────────────
const ring = (n, r, rot = -Math.PI / 2) => Array.from({ length: n }, (_, i) => {
  const a = rot + (i * 2 * Math.PI) / n
  return [Math.cos(a) * r, Math.sin(a) * r]
})
const star = Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5
  const r = i % 2 ? 0.45 : 1
  return [Math.cos(a) * r, Math.sin(a) * r]
})

export const SHAPES = {
  square: { kind: 'rect', r: 0.35 },
  triangle: { kind: 'poly', pts: [[0, -1], [1, 0.85], [-1, 0.85]] },
  circle: { kind: 'circle' },
  star: { kind: 'poly', pts: star },
  hexagon: { kind: 'poly', pts: ring(6, 1, 0) },
  diamond: { kind: 'poly', pts: [[0, -1], [0.8, 0], [0, 1], [-0.8, 0]] },
  capsule: { kind: 'capsule' },
  plus: { kind: 'poly', pts: [[-0.35, -1], [0.35, -1], [0.35, -0.35], [1, -0.35], [1, 0.35], [0.35, 0.35], [0.35, 1], [-0.35, 1], [-0.35, 0.35], [-1, 0.35], [-1, -0.35], [-0.35, -0.35]] },
}

/** SVG path（viewBox -1 -1 2 2） */
export function shapeSvgPath(shape) {
  const s = SHAPES[shape] ?? SHAPES.square
  const f = n => +n.toFixed(3)
  if (s.kind === 'poly') return 'M' + s.pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z'
  if (s.kind === 'circle') return 'M-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0Z'
  if (s.kind === 'capsule') return 'M-0.45 -0.55a0.45 0.45 0 0 1 0.9 0v1.1a0.45 0.45 0 0 1 -0.9 0Z'
  return 'M-0.65 -1h1.3a0.35 0.35 0 0 1 0.35 0.35v1.3a0.35 0.35 0 0 1 -0.35 0.35h-1.3a0.35 0.35 0 0 1 -0.35 -0.35v-1.3a0.35 0.35 0 0 1 0.35 -0.35Z'
}

/** 在 canvas 上畫造型（已 translate 到中心、scale 到半徑） */
export function traceShape(ctx, shape) {
  const s = SHAPES[shape] ?? SHAPES.square
  ctx.beginPath()
  if (s.kind === 'poly') {
    s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
  } else if (s.kind === 'circle') {
    ctx.arc(0, 0, 1, 0, Math.PI * 2)
  } else if (s.kind === 'capsule') {
    ctx.roundRect(-0.45, -1, 0.9, 2, 0.45)
  } else {
    ctx.roundRect(-1, -1, 2, 2, s.r)
  }
}

// ── 本機存檔 ────────────────────────────────────────────────
const KEYS = GR.storage

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch { return fallback }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* 私密模式寫不進去就算了 */ }
}

/** 單人角色選擇：{ character, color } */
export function loadCharacter() {
  const v = readJson(KEYS.character, null)
  const ch = characterById(v?.character)
  return { character: ch.id, color: colorById(v?.color ?? ch.color).id }
}
export const saveCharacter = v => writeJson(KEYS.character, { character: v.character, color: v.color })

/** 單人最高分（公尺） */
export function loadBest() {
  const v = readJson(KEYS.best, 0)
  return Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0
}
export const saveBest = m => writeJson(KEYS.best, Math.max(0, Math.floor(m)))

/** 同機設定 */
export const DEFAULT_LOCAL_SETTINGS = { layout4: LOCAL.defaultLayout4, zoneOpacity: 0.14, showAvatars: true, vibrate: true, targetScore: LOCAL.defaultTargetScore }
export function loadLocalSettings() {
  const v = readJson(KEYS.localSettings, {})
  const s = { ...DEFAULT_LOCAL_SETTINGS, ...(v && typeof v === 'object' ? v : {}) }
  if (!LOCAL.layouts4.includes(s.layout4)) s.layout4 = LOCAL.defaultLayout4
  if (!LOCAL.targetScoreOptions.includes(s.targetScore)) s.targetScore = LOCAL.defaultTargetScore
  s.zoneOpacity = Math.min(0.4, Math.max(0, +s.zoneOpacity || 0))
  return s
}
export const saveLocalSettings = s => writeJson(KEYS.localSettings, s)

/** 同機各座位上次的選擇（陣列） */
export const loadLocalPicks = () => {
  const v = readJson(KEYS.localPicks, [])
  return Array.isArray(v) ? v : []
}
export const saveLocalPicks = picks => writeJson(KEYS.localPicks, picks.map(p => ({ character: p.character, color: p.color })))

/** 新回合的 seed（UI 端可以用 Math.random；模擬核心不行） */
export const newSeed = () => (Math.random() * 0x100000000) >>> 0

/** 距離（公尺）：與核心的 distanceOf 同一公式 */
export const metersOf = xFp => Math.max(0, Math.floor((xFp - GR.physics.startX) / (GR.pxPerMeter * GR.fp)))
