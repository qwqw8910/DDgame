// 繪圖步驟的格式：畫線、填色。只有純計算，不碰 canvas。
//   { k: 'line', c: 色碼, w: 粗細, t: 開始毫秒, d: 歷時毫秒, p: "x,y,x,y,…" }
//   { k: 'fill', c: 色碼, t: 開始毫秒, p: "x,y" }
// 座標以格子邊長 = UNIT 為單位，可以超出格子 OVERFLOW。

export const UNIT = 1024
export const OVERFLOW = 102
export const WHITE = '#ffffff'

// 單筆長度配合 server/lib/socketGuard.js 的字串上限
export const LIMITS = { ops: 500, fills: 100, bytes: 30 * 1024, pathChars: 2000 }

const TOLERANCE = 2 // 簡化筆跡時最多偏離多少

export const clampUnit = v => Math.round(Math.min(UNIT + OVERFLOW, Math.max(-OVERFLOW, v)))
export const parsePath = p => p.split(',').map(Number)

// Douglas–Peucker：points 是 [x, y, x, y, …]，回傳同樣格式、點數較少的陣列
export function simplify(points, tolerance = TOLERANCE) {
  const count = points.length / 2
  if (count < 3) return points
  const keep = new Uint8Array(count)
  keep[0] = keep[count - 1] = 1
  const ranges = [[0, count - 1]]
  while (ranges.length) {
    const [from, to] = ranges.pop()
    const ax = points[from * 2], ay = points[from * 2 + 1]
    const dx = points[to * 2] - ax, dy = points[to * 2 + 1] - ay
    const length = Math.hypot(dx, dy)
    let farthest = 0, index = 0
    for (let i = from + 1; i < to; i++) {
      const px = points[i * 2] - ax, py = points[i * 2 + 1] - ay
      const distance = length ? Math.abs(dy * px - dx * py) / length : Math.hypot(px, py)
      if (distance > farthest) { farthest = distance; index = i }
    }
    if (farthest <= tolerance) continue
    keep[index] = 1
    ranges.push([from, index], [index, to])
  }
  return points.filter((_, i) => keep[i >> 1])
}

// 太長的一筆拆開；相鄰兩段共用一個點，接起來不會斷
function splitPath(points) {
  const parts = []
  let part = [], length = 0
  for (let i = 0; i < points.length; i += 2) {
    const size = `${points[i]},${points[i + 1]},`.length
    if (length + size > LIMITS.pathChars) {
      parts.push(part)
      part = part.slice(-2)
      length = part.join(',').length + 1
    }
    part.push(points[i], points[i + 1])
    length += size
  }
  parts.push(part)
  return parts
}

export function lineOps(points, { c, w, t, d }) {
  const parts = splitPath(simplify(points))
  const each = Math.round(d / parts.length)
  return parts.map((part, i) => ({ k: 'line', c, w, t: t + each * i, d: each, p: part.join(',') }))
}

export const fillOp = (x, y, { c, t }) => ({ k: 'fill', c, t, p: `${x},${y}` })

export const sizeOf = ops => JSON.stringify(ops).length

export const withinLimits = ops => ops.length <= LIMITS.ops
  && ops.filter(op => op.k === 'fill').length <= LIMITS.fills
  && sizeOf(ops) <= LIMITS.bytes
