// 油漆桶：從一點往外填滿顏色相近的區域

const TOLERANCE = 40 // 三個色版的差距總和；線條邊緣的半透明像素多半超過，由 tintEdge 補上

const MIX_ERROR = 40 // 和「底色＋線條色」的混合差多少以內，才當成線條邊緣

const parseHex = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))

export function isColorAt(ctx, x, y, hex) {
  const px = ctx.getImageData(x, y, 1, 1).data
  return parseHex(hex).every((v, i) => v === px[i])
}

// 線條邊緣的半透明像素 = 底色和線條色的混合；把其中的底色換成新顏色，線條才不會留白邊或變鋸齒。
// 先從鄰近像素找出線條色，算出底色占幾成；不是這種混合色的像素（別的色塊）不動它
function tintEdge(px, before, filled, width, base, color) {
  const height = filled.length / width
  const near = [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => [dx, dy]))
  const gap = (i, c) => Math.abs(before[i * 4] - c[0]) + Math.abs(before[i * 4 + 1] - c[1]) + Math.abs(before[i * 4 + 2] - c[2])
  const done = new Uint8Array(filled)

  function tint(i, x, y) {
    const mine = gap(i, base)
    let best = mine, share = 0
    for (const [dx, dy] of near) {
      if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue
      const j = i + dy * width + dx
      const theirs = gap(j, base)
      if (theirs <= best) continue
      const mix = base.map((v, k) => v + (before[j * 4 + k] - v) * mine / theirs)
      if (gap(i, mix) > MIX_ERROR) continue
      best = theirs
      share = 1 - mine / theirs
    }
    if (share) for (let k = 0; k < 3; k++) px[i * 4 + k] = before[i * 4 + k] + (color[k] - base[k]) * share
  }

  // 半透明的邊最多兩個像素寬
  let edge = []
  for (let i = 0; i < filled.length; i++) if (filled[i]) edge.push(i)
  for (let ring = 0; ring < 2; ring++) {
    const next = []
    for (const i of edge) {
      const x = i % width, y = (i - x) / width
      for (const [dx, dy] of near) {
        if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue
        const j = i + dy * width + dx
        if (done[j]) continue
        done[j] = 1
        tint(j, x + dx, y + dy)
        next.push(j)
      }
    }
    edge = next
  }
}

// mask：只有標 1 的像素可以填（切片的範圍），省略就是整張
export function floodFill(ctx, x, y, hex, mask) {
  const { width, height } = ctx.canvas
  if (x < 0 || y < 0 || x >= width || y >= height) return
  const image = ctx.getImageData(0, 0, width, height)
  const px = image.data
  const total = width * height
  const start = y * width + x
  const [r0, g0, b0] = px.subarray(start * 4, start * 4 + 3)
  const [r, g, b] = parseHex(hex)
  if (r === r0 && g === g0 && b === b0) return

  const filled = new Uint8Array(total)
  const open = i => !filled[i] && (!mask || mask[i])
    && Math.abs(px[i * 4] - r0) + Math.abs(px[i * 4 + 1] - g0) + Math.abs(px[i * 4 + 2] - b0) <= TOLERANCE

  // 一次填一整段橫線，再把上下兩排碰得到的段落排進來
  const seeds = [start]
  while (seeds.length) {
    const i = seeds.pop()
    if (!open(i)) continue
    const rowStart = i - (i % width)
    let left = i, right = i
    while (left > rowStart && open(left - 1)) left--
    while (right < rowStart + width - 1 && open(right + 1)) right++
    filled.fill(1, left, right + 1)
    for (const from of [left - width, left + width]) {
      if (from < 0 || from >= total) continue
      let inside = false
      for (let j = from; j <= from + right - left; j++) {
        const ok = open(j)
        if (ok && !inside) seeds.push(j)
        inside = ok
      }
    }
  }

  const before = px.slice()
  for (let i = 0; i < total; i++) if (filled[i]) px.set([r, g, b], i * 4)
  tintEdge(px, before, filled, width, [r0, g0, b0], [r, g, b])
  ctx.putImageData(image, 0, 0)
}
