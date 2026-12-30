// 殘邊寬度與四邊亮燈：看重畫後的像素，不看筆跡，擦掉的線不算、填色算

import { CELL_PX, PAD_PX } from './render.js'

export const STRIP_MAX = 0.4   // 殘邊最多加深到這裡（占格子邊長的比例）
const STRIP_MARGIN = 0.05      // 找到線條後再多露一點
const LAMP_REACH = 0.03        // 離邊多近算「畫到邊」
const INK_DIFF = 24            // 和白色差多少才算有畫
const MIN_PIXELS = 3           // 一排至少幾個像素，避免雜點

// 每一側離最近的內容多遠（0 = 貼邊，Infinity = STRIP_MAX 內都是空白）
export function edgeDistances(sheet) {
  const { data } = sheet.getImageData(PAD_PX, PAD_PX, CELL_PX, CELL_PX)
  const hasInk = (row, col) => {
    const i = (row * CELL_PX + col) * 4
    return 765 - data[i] - data[i + 1] - data[i + 2] > INK_DIFF
  }
  const last = CELL_PX - 1
  const scan = (at) => {
    for (let depth = 0; depth <= STRIP_MAX * CELL_PX; depth++) {
      let count = 0
      for (let i = 0; i < CELL_PX; i++) if (at(depth, i) && ++count >= MIN_PIXELS) return depth / CELL_PX
    }
    return Infinity
  }
  return {
    top: scan((d, i) => hasInk(d, i)),
    bottom: scan((d, i) => hasInk(last - d, i)),
    left: scan((d, i) => hasInk(i, d)),
    right: scan((d, i) => hasInk(i, last - d)),
  }
}

// reach：離邊多近才亮；中心格傳虛線的位置，超過虛線就亮
export const isLit = (distance, reach = LAMP_REACH) => distance <= reach

// 要露出多寬；0 = 隔壁這一側是空的
export function stripDepth(distance, base) {
  if (distance > STRIP_MAX) return 0
  return Math.min(STRIP_MAX, Math.max(base, distance + STRIP_MARGIN))
}
