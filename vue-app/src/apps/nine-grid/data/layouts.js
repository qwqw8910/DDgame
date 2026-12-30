// 一張圖怎麼切，代號由伺服器給：'g' = 九宮格，'m片數-線索%-角度' = 切片。
// 兩種都是外圍照著旁邊露出來的原圖接著畫，正中央（C）最後才補。
// 每一塊 piece：
//   frame    在整張圖上的正方形範圍（整張圖邊長 = 1），也是作畫時那張紙的範圍
//   outline  要畫的形狀；label 放名字的位置；pen 畫筆粗細的倍率（紙越大要越細，拼起來才一樣粗）
//   clip、clue、seam、contains  外圍才有：拼圖時的裁切、看得到的原圖、和原圖的交界、點在不在範圍裡

import { sliceShape } from './slices.js'
import { SLICE_PERCENT } from './constants.js'

const PEN_FRAME = 0.5 // 紙是整張圖的一半大時，畫筆是原本的粗細
const square = ({ x, y, size }) => [[x, y], [x + size, y], [x + size, y + size], [x, y + size]]
const centerPiece = size => {
  const frame = { x: 0.5 - size / 2, y: 0.5 - size / 2, size }
  return { id: 'C', name: '正中央', frame, outline: square(frame), label: [0.5, 0.5], pen: PEN_FRAME / size }
}

// ── 九宮格 ──
// 外圍 8 格的紙都是整張圖的 2/3 寬：自己那格占 1/4，其餘 3/4 都看得到原圖，正中央整格都在裡面。
//   左上 = 左上 2×2 格；上 = 靠上置中，左右鄰居各露一半；其他方向照轉
const CELL = 1 / 3
const PAPER = 2 / 3
const GROW = 0.002 // 拼起來時每格多露一點點，接縫才不會透出白線

// 紙的範圍扣掉自己那格：沿著紙邊走一圈，碰到自己那格就繞進去（角落是 L 形，上下左右是 ㄇ 形）
function clueOf(frame, cell) {
  const inside = ([x, y]) => x > cell.x - 1e-9 && x < cell.x + cell.size + 1e-9 && y > cell.y - 1e-9 && y < cell.y + cell.size + 1e-9
  const paper = square(frame), own = square(cell)
  const corner = paper.findIndex(inside)
  if (corner >= 0) { // 自己那格在紙的角落：用它對面的角代替紙的那個角
    const [prev, next, across] = [3, 1, 2].map(i => own[(corner + i) % 4])
    return [...paper.slice(0, corner), prev, across, next, ...paper.slice(corner + 1)]
  }
  // 自己那格貼著紙的某一邊：在那一邊的中間挖進去
  const edge = [0, 1, 2, 3].find(i => [own[i], own[(i + 1) % 4]].every(([x, y]) => (i % 2 ? Math.abs(x - paper[i][0]) : Math.abs(y - paper[i][1])) < 1e-9))
  return [...paper.slice(0, edge + 1), own[edge], own[(edge + 3) % 4], own[(edge + 2) % 4], own[(edge + 1) % 4], ...paper.slice(edge + 1)]
}
function gridCell(id, row, col, name) {
  const x0 = col * CELL, y0 = row * CELL
  const start = i => [0, (1 - PAPER) / 2, 1 - PAPER][i]
  const frame = { x: start(col), y: start(row), size: PAPER }
  const outline = square({ x: x0, y: y0, size: CELL })
  return {
    id, name, frame, outline, pen: PEN_FRAME / PAPER,
    clue: clueOf(frame, { x: x0, y: y0, size: CELL }),
    clip: square({ x: x0 - GROW, y: y0 - GROW, size: CELL + GROW * 2 }),
    seam: [...outline, outline[0]],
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
