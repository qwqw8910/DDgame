// 一張圖怎麼切，代號由伺服器給：'g' = 九宮格，'m片數-線索%-角度' = 切片。
// 兩種都是外圍照著原圖正中央的一部分往外畫，正中央（C）最後才補。
// 每一塊 piece：
//   frame    在整張圖上的正方形範圍（整張圖邊長 = 1），也是作畫時那張紙的範圍
//   outline  要畫的形狀；label 放名字的位置；pen 畫筆粗細的倍率（紙越大要越細，拼起來才一樣粗）
//   clip、clue、seam、contains  外圍才有：拼圖時的裁切、看得到的原圖、線索的框、點在不在範圍裡

import { sliceShape } from './slices.js'
import { SLICE_PERCENT } from './constants.js'

const PEN_FRAME = 0.5 // 紙是整張圖的一半大時，畫筆是原本的粗細
const square = ({ x, y, size }) => [[x, y], [x + size, y], [x + size, y + size], [x, y + size]]
const centerPiece = size => {
  const frame = { x: 0.5 - size / 2, y: 0.5 - size / 2, size }
  return { id: 'C', name: '正中央', frame, outline: square(frame), label: [0.5, 0.5], pen: PEN_FRAME / size }
}

// ── 九宮格 ──
// 正中央那格再切 3×3（1～8 繞著中心），外圍 8 格各看靠自己那側的 3 小塊。
//   1 2 3    上 = 1 2 3 一整排；左上 = 1 2 4 的 L 形；其他方向照轉
//   4   5
//   6 7 8    紙的範圍 = 自己那格＋線索：上下左右是整張圖的 4/9，角落是 5/9
const CELL = 1 / 3
const TILE = 1 / 9
const GROW = 0.002 // 拼起來時每格多露一點點，接縫才不會透出白線

// 角落從碰到自己那格的點往兩邊各走 2 小塊；上下左右是整排
function clueOf(row, col) {
  const [ox, oy] = [col, row].map(i => (i === 2 ? 2 / 3 : 1 / 3))
  const [sx, sy] = [col, row].map(i => (i === 2 ? -TILE : TILE))
  const w = col === 1 ? 3 : 1, h = row === 1 ? 3 : 1
  const shape = row !== 1 && col !== 1
    ? [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]]
    : [[0, 0], [w, 0], [w, h], [0, h]]
  return shape.map(([x, y]) => [ox + x * sx, oy + y * sy])
}
function gridCell(id, row, col, name) {
  const x0 = col * CELL, y0 = row * CELL
  const paper = CELL + TILE * (row !== 1 && col !== 1 ? 2 : 1)
  const start = i => [0, (1 - paper) / 2, 1 - paper][i]
  const clue = clueOf(row, col)
  return {
    id, name, clue, pen: PEN_FRAME / paper,
    frame: { x: start(col), y: start(row), size: paper },
    outline: square({ x: x0, y: y0, size: CELL }),
    clip: square({ x: x0 - GROW, y: y0 - GROW, size: CELL + GROW * 2 }),
    seam: [...clue, clue[0]],
    label: [x0 + CELL / 2, y0 + CELL / 2],
    contains: (x, y, slack = 0) => x >= x0 - slack && x <= x0 + CELL + slack && y >= y0 - slack && y <= y0 + CELL + slack,
  }
}
const GRID = [
  gridCell('T', 0, 1, '上面'), gridCell('R', 1, 2, '右邊'), gridCell('B', 2, 1, '下面'), gridCell('L', 1, 0, '左邊'),
  gridCell('TL', 0, 0, '左上角'), gridCell('TR', 0, 2, '右上角'), gridCell('BR', 2, 2, '右下角'), gridCell('BL', 2, 0, '左下角'),
  centerPiece(CELL),
]

// ── 切片 ──
// percent = 看得到的原圖占整張圖面積的百分比；angle：0～99，從一圈的百分之幾開始切
function sliceLayout(n, percent, angle) {
  const inner = Math.sqrt(percent / 100)
  return [
    ...Array.from({ length: n }, (_, i) => {
      const shape = sliceShape(i, n, inner, angle / 100 * 4)
      return { id: `S${i}`, name: `第 ${i + 1} 片`, pen: PEN_FRAME / shape.frame.size, ...shape }
    }),
    centerPiece(inner),
  ]
}

const build = (key, pieces) => ({ key, grid: key === GRID_KEY, pieces, byId: Object.fromEntries(pieces.map(p => [p.id, p])), order: pieces.map(p => p.id) })
export const GRID_KEY = 'g'
const cache = { [GRID_KEY]: build(GRID_KEY, GRID) }
export function layoutOf(key) {
  if (cache[key]) return cache[key]
  const slices = /^m([2-7])-(\d+)-(\d+)$/.exec(key)?.slice(1).map(Number)
  return slices ? (cache[key] = build(key, sliceLayout(...slices))) : cache[GRID_KEY]
}

// 一個人畫中間，其他人平分外圈；人數不夠時照最少的切（大廳預覽用）
export const layoutKey = (kind, players, percent = SLICE_PERCENT, angle = 0) =>
  (kind === 'slices' ? `m${Math.min(8, Math.max(3, players)) - 1}-${percent}-${angle}` : GRID_KEY)
