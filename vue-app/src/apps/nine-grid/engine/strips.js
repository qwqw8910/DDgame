// 這一格看得到的殘邊：鄰居畫好的格子裁出靠近自己的那一側

import { stripDepth } from './bleed.js'

// cells：畫好的格子 id → { sheet, distances }；base：最少露出多寬（占格子邊長的比例）
export const visibleStrips = (layout, cellId, cells, base) => layout.stripsOf(cellId).flatMap(({ side, from, edge }) => {
  const done = cells[from]
  return done ? [{ side, edge, sheet: done.sheet, depth: stripDepth(done.distances[edge], base) }] : []
})
