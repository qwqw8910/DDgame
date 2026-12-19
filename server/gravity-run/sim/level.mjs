// ================================================================
//  重力跑者 — 關卡（區塊式程序生成）
//
//  走廊由固定寬度的區塊接成；第 i 個區塊只由 (seed, i) 決定（難度、速度也只看 i），
//  所以每台裝置與伺服器可以各自產生，也能直接跳到任意區塊。
//  模板是 gravity-run-chunks.json 的字元圖：
//    '.' 空  '#' 實心（擋路、可站）  '^' 'v' '<' '>' 尖刺（碰到就死，尖端朝向）
//  每個模板左右各 seamCols 欄必須是「只有天花板與地板」的平地，任兩個區塊才能無縫銜接。
// ================================================================
import { mulberry32, hash32, randInt } from './rng.mjs'

export const EMPTY = 0
export const SOLID = 1
export const SPIKE_UP = 2
export const SPIKE_DOWN = 3
export const SPIKE_LEFT = 4
export const SPIKE_RIGHT = 5

const CHAR_CODE = { '.': EMPTY, '#': SOLID, '^': SPIKE_UP, 'v': SPIKE_DOWN, '<': SPIKE_LEFT, '>': SPIKE_RIGHT }
// 上下鏡像時尖刺方向跟著翻
const MIRROR_CODE = [EMPTY, SOLID, SPIKE_DOWN, SPIKE_UP, SPIKE_LEFT, SPIKE_RIGHT]

export const isSpike = code => code >= SPIKE_UP

/** 字元圖 → Uint8Array（row-major，rows × cols）；格式不對直接丟錯 */
export function parseGrid(rows, nRows, nCols, id = '?') {
  if (!Array.isArray(rows) || rows.length !== nRows) throw new Error(`chunk ${id}: 需要 ${nRows} 列`)
  const grid = new Uint8Array(nRows * nCols)
  rows.forEach((line, r) => {
    if (typeof line !== 'string' || line.length !== nCols) throw new Error(`chunk ${id}: 第 ${r} 列需要 ${nCols} 字`)
    for (let c = 0; c < nCols; c++) {
      const code = CHAR_CODE[line[c]]
      if (code === undefined) throw new Error(`chunk ${id}: 未知字元 '${line[c]}'`)
      grid[r * nCols + c] = code
    }
  })
  return grid
}

export function mirrorGrid(grid, nRows, nCols) {
  const out = new Uint8Array(grid.length)
  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) out[(nRows - 1 - r) * nCols + c] = MIRROR_CODE[grid[r * nCols + c]]
  }
  return out
}

/** 檢查左右銜接欄：只有第 0 列（天花板）與最後一列（地板）是實心 */
export function seamOk(grid, nRows, nCols, seamCols) {
  for (let c = 0; c < nCols; c++) {
    if (c >= seamCols && c < nCols - seamCols) continue
    for (let r = 0; r < nRows; r++) {
      const want = r === 0 || r === nRows - 1 ? SOLID : EMPTY
      if (grid[r * nCols + c] !== want) return false
    }
  }
  return true
}

/** 讀取 chunks JSON → 模板清單（start 與一般模板分開） */
export function compileTemplates(config, chunksJson) {
  const { rows, chunkCols, seamCols } = config
  const build = (t) => {
    const grid = parseGrid(t.rows, rows, chunkCols, t.id)
    if (!seamOk(grid, rows, chunkCols, seamCols)) throw new Error(`chunk ${t.id}: 左右 ${seamCols} 欄必須是平地`)
    return { id: t.id, tier: t.tier ?? 0, mirror: t.mirror !== false, grid, mirrored: t.mirror !== false ? mirrorGrid(grid, rows, chunkCols) : grid }
  }
  return { start: build({ ...chunksJson.start, id: 'start', tier: -1, mirror: false }), list: chunksJson.templates.map(build) }
}

export function tierOf(config, i) {
  const d = config.difficulty
  if (i < d.startChunks) return -1
  return Math.min(d.maxTier, Math.floor((i - d.startChunks) / d.chunksPerTier))
}

export function speedLevelOf(config, i) {
  const s = config.speed
  return Math.max(0, Math.min(s.levels.length - 1, Math.floor(i / s.chunksPerLevel)))
}

/** 第 i 區塊可能出現的模板（依難度階層）與權重 */
export function poolFor(config, templates, i) {
  const tier = tierOf(config, i)
  if (tier < 0) return [{ t: templates.start, w: 1 }]
  return templates.list.filter(t => t.tier <= tier).map(t => ({ t, w: t.tier === tier ? config.difficulty.currentTierWeight : 1 }))
}

/** 產生第 i 區塊：純函式，只看 (seed, i) */
export function generateChunk(config, templates, seed, i) {
  const idx = i < 0 ? 0 : i
  const pool = poolFor(config, templates, idx)
  const next = mulberry32(hash32(seed, idx))
  let total = 0
  for (const p of pool) total += p.w
  let pick = randInt(next, total)
  let chosen = pool[0].t
  for (const p of pool) {
    if (pick < p.w) { chosen = p.t; break }
    pick -= p.w
  }
  const mirrored = chosen.mirror && (next() & 1) === 1
  const level = speedLevelOf(config, idx)
  return {
    index: i,
    templateId: chosen.id,
    mirrored,
    tier: chosen.tier,
    speedLevel: level,
    speed: config.speed.levels[level],
    grid: mirrored ? chosen.mirrored : chosen.grid,
  }
}

/**
 * 關卡查詢物件：快取區塊（快取不影響結果，因為區塊是純函式產生的）。
 * x 以定點子單位表示；tileAt 用格座標。
 */
export function createLevel(config, templates, seed) {
  const cache = new Map()
  const { rows, chunkCols, tile, fp } = config
  const tileFp = tile * fp
  const chunkFp = chunkCols * tileFp

  function chunk(i) {
    let c = cache.get(i)
    if (!c) {
      c = generateChunk(config, templates, seed, i)
      cache.set(i, c)
    }
    return c
  }

  function tileAt(tx, ty) {
    if (ty < 0 || ty >= rows) return EMPTY
    const ci = Math.floor(tx / chunkCols)
    const col = tx - ci * chunkCols
    return chunk(ci).grid[ty * chunkCols + col]
  }

  const chunkIndexAtX = x => Math.floor(x / chunkFp)
  const speedAtX = x => chunk(chunkIndexAtX(x)).speed

  return { seed, chunk, tileAt, speedAtX, chunkIndexAtX, tileFp, chunkFp, rows, chunkCols }
}

/** 測試／可解性 bot 用：以指定的區塊序列（含速度）建立關卡；序列之外都是平地 */
export function createFixedLevel(config, chunks) {
  const { rows, chunkCols, tile, fp } = config
  const tileFp = tile * fp
  const chunkFp = chunkCols * tileFp
  const flat = new Uint8Array(rows * chunkCols)
  for (let c = 0; c < chunkCols; c++) { flat[c] = SOLID; flat[(rows - 1) * chunkCols + c] = SOLID }
  const at = i => chunks[i] ?? { grid: flat, speed: chunks[chunks.length - 1].speed }
  const tileAt = (tx, ty) => {
    if (ty < 0 || ty >= rows) return EMPTY
    const ci = Math.floor(tx / chunkCols)
    return at(ci).grid[ty * chunkCols + (tx - ci * chunkCols)]
  }
  const chunkIndexAtX = x => Math.floor(x / chunkFp)
  return { seed: 0, chunk: at, tileAt, speedAtX: x => at(chunkIndexAtX(x)).speed, chunkIndexAtX, tileFp, chunkFp, rows, chunkCols }
}
