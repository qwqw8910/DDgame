// ================================================================
//  重力跑者 — 鏡頭：邏輯座標（像素，走廊高 WORLD_H）→ 螢幕 CSS 像素
//
//  走廊高度塞滿畫面高度（太窄的畫面改以寬度 MIN_VIEW_W 為準並上下置中）。
//  鏡頭左緣跟著模擬裡的追擊線 chaseX：
//    local  ：左緣 = 追擊線（落後出畫面 = 淘汰，看到的就是判定）
//    endless：左緣 = 追擊線 − ENDLESS_MARGIN，讓追擊線本身畫在畫面左側
// ================================================================
import { WORLD_H } from '../data/constants.js'

const MIN_VIEW_W = 480
export const ENDLESS_MARGIN = 40

export function computeView(cssW, cssH, chaseXpx, mode) {
  const scale = Math.max(0.1, Math.min(cssH / WORLD_H, cssW / MIN_VIEW_W))
  const width = cssW / scale
  const oy = (cssH - WORLD_H * scale) / 2
  const left = mode === 'local' ? chaseXpx : chaseXpx - ENDLESS_MARGIN
  return { scale, width, height: WORLD_H, left, oy }
}

/** 世界座標 → CSS 像素（給 DOM 疊層用） */
export const worldToScreen = (view, x, y) => ({ x: (x - view.left) * view.scale, y: view.oy + y * view.scale })
