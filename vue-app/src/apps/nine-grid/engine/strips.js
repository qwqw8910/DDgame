// 補中間的人看得到的邊：把四周畫好的外圍拼起來，再從中間那格的上下左右各裁一塊

import { stripDepth, edgeDistances } from './bleed.js'
import { CELL_PX, PAD_PX, createSheet, drawPiece } from './render.js'

const AROUND = [
  { side: 'top', edge: 'bottom', dx: 0, dy: -1 }, { side: 'right', edge: 'left', dx: 1, dy: 0 },
  { side: 'bottom', edge: 'top', dx: 0, dy: 1 }, { side: 'left', edge: 'right', dx: -1, dy: 0 },
]
// cells：畫好的 id → { sheet }；base：最少露出多寬（占中間那格邊長的比例）
export function stripsAround(layout, cells, base) {
  const { x, y, size } = layout.byId.C.frame
  const whole = CELL_PX / size // 整張圖在這個比例下多大
  return AROUND.map(({ side, edge, dx, dy }) => {
    const sheet = createSheet()
    sheet.translate(PAD_PX - (x + dx * size) * whole, PAD_PX - (y + dy * size) * whole)
    for (const piece of layout.pieces) if (piece.id !== 'C' && cells[piece.id]) drawPiece(sheet, cells[piece.id].sheet, piece, whole)
    return { side, edge, sheet, depth: stripDepth(edgeDistances(sheet)[edge], base) }
  })
}
