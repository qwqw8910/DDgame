// 一張圖怎麼切。伺服器給的代號：'grid' = 九宮格，'s3'～'s8' = 中心＋幾片切片。
// 每一塊 piece：
//   frame    在整張圖上的正方形範圍（整張圖邊長 = 1），也是作畫時那張紙的範圍
//   outline  要畫的形狀；label 放名字的位置
//   stage    先後順序。九宮格：中心 0 → 十字 1 → 角落 2；切片：中心 0 → 切片 3
//   clip、clue、seam、contains  只有切片有，見 slices.js

import { sliceShape } from './slices.js'

const square = ({ x, y, size }) => [[x, y], [x + size, y], [x + size, y + size], [x, y + size]]

// ── 九宮格 ──
const cell = (id, row, col, stage, name) => {
  const frame = { x: col / 3, y: row / 3, size: 1 / 3 }
  return { id, row, col, stage, name, frame, outline: square(frame), label: [(col + 0.5) / 3, (row + 0.5) / 3], pen: 1 }
}
// 照作畫的先後排；單機試畫與回放照這個順序
const GRID = [
  cell('C', 1, 1, 0, '正中央'),
  cell('T', 0, 1, 1, '上面'), cell('R', 1, 2, 1, '右邊'), cell('B', 2, 1, 1, '下面'), cell('L', 1, 0, 1, '左邊'),
  cell('TL', 0, 0, 2, '左上角'), cell('TR', 0, 2, 2, '右上角'), cell('BR', 2, 2, 2, '右下角'), cell('BL', 2, 0, 2, '左下角'),
]

// 殘邊與亮燈都由「先後順序」推出來：看得到比自己早畫的鄰居，要替比自己晚畫的鄰居留線條
const STEP = { top: [-1, 0], right: [0, 1], bottom: [1, 0], left: [0, -1] }
const OPPOSITE = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' }
const neighbours = me => Object.entries(STEP).flatMap(([side, [dr, dc]]) => {
  const found = GRID.find(p => p.row === me.row + dr && p.col === me.col + dc)
  return found ? [{ side, id: found.id, stage: found.stage }] : []
})

// ── 切片 ──
const CENTER_FRAME = { x: 0.25, y: 0.25, size: 0.5 }
const sliceLayout = n => [
  { id: 'C', stage: 0, name: '正中央', frame: CENTER_FRAME, outline: square(CENTER_FRAME), label: [0.5, 0.5], pen: 1 },
  ...Array.from({ length: n }, (_, i) => {
    const shape = sliceShape(i, n)
    // pen：紙的範圍越大，畫筆要越細，拼起來粗細才和中心一樣
    return { id: `S${i}`, stage: 3, name: `第 ${i + 1} 片`, pen: CENTER_FRAME.size / shape.frame.size, ...shape }
  }),
]

function build(key, pieces) {
  const grid = key === 'grid'
  const byId = Object.fromEntries(pieces.map(p => [p.id, p]))
  return {
    key, grid, pieces, byId,
    order: pieces.map(p => p.id),
    // 看得到的殘邊：side = 在自己的哪一側，edge = 取鄰居的哪一側（切片看到的是 clue，不是殘邊）
    stripsOf: id => (grid ? neighbours(byId[id]).filter(n => n.stage < byId[id].stage)
      .map(n => ({ side: n.side, from: n.id, edge: OPPOSITE[n.side] })) : []),
    // 要留線條的方向（四邊亮燈）；角落與切片沒有人接在後面
    lampSidesOf: id => (grid ? neighbours(byId[id]).filter(n => n.stage > byId[id].stage).map(n => n.side)
      : id === 'C' ? Object.keys(STEP) : []),
  }
}

const cache = { grid: build('grid', GRID) }
export function layoutOf(key) {
  if (cache[key]) return cache[key]
  const n = Number(/^s([3-8])$/.exec(key)?.[1])
  return n ? (cache[key] = build(key, sliceLayout(n))) : cache.grid
}

// 大廳預覽用：這個玩法、這個人數會怎麼切
export const previewKey = (layout, players) => (layout === 'slices' ? `s${Math.min(8, Math.max(3, players))}` : 'grid')
