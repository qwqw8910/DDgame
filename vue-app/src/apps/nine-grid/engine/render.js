// 固定尺寸重畫：每台裝置都在同樣大小的畫布上照步驟重畫，再縮放顯示。
// 填色對尺寸很敏感（圓圈差一點沒封口，大小不同就可能漏或不漏），所以不能直接畫在螢幕大小的畫布上。

import { UNIT, OVERFLOW, WHITE, parsePath } from './ops.js'
import { floodFill, isColorAt } from './fill.js'

export const CELL_PX = 512
const SCALE = CELL_PX / UNIT
export const PAD_PX = Math.round(OVERFLOW * SCALE)
export const SHEET_PX = CELL_PX + PAD_PX * 2 // 含四周可以超出的範圍

// 轉折處修圓的範圍（座標單位）：轉得急是尖角，只修一點；轉得緩是弧線，修大一點才順
const CORNER = 12
const CURVE = 60

const toPx = v => PAD_PX + v * SCALE
const toPixel = v => Math.min(SHEET_PX - 1, Math.round(toPx(v)))

export function createSheet() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SHEET_PX
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  clearSheet(ctx)
  return ctx
}

export function clearSheet(ctx) {
  ctx.fillStyle = WHITE
  ctx.fillRect(0, 0, SHEET_PX, SHEET_PX)
}

// 急轉 60 度以上算尖角，30 度以下算弧線，中間漸變
function cornerReach(ax, ay, bx, by) {
  const cos = -(ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1)
  return CORNER + (CURVE - CORNER) * Math.min(1, Math.max(0, (cos - 0.5) / 0.366))
}

// points 是 [x, y, x, y, …]
export function drawLine(ctx, points, color, width) {
  const last = points.length - 2
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineWidth = width * SCALE
  ctx.beginPath()
  if (last === 0) {
    ctx.arc(toPx(points[0]), toPx(points[1]), ctx.lineWidth / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  ctx.moveTo(toPx(points[0]), toPx(points[1]))
  for (let i = 2; i < last; i += 2) {
    const x = points[i], y = points[i + 1]
    const back = [points[i - 2] - x, points[i - 1] - y]
    const ahead = [points[i + 2] - x, points[i + 3] - y]
    const reach = cornerReach(...back, ...ahead)
    const toward = ([dx, dy]) => { // 從轉折點往那個方向走一小段
      const part = Math.min(0.5, reach / (Math.hypot(dx, dy) || 1))
      return [toPx(x + dx * part), toPx(y + dy * part)]
    }
    ctx.lineTo(...toward(back))
    ctx.quadraticCurveTo(toPx(x), toPx(y), ...toward(ahead))
  }
  ctx.lineTo(toPx(points[last]), toPx(points[last + 1]))
  ctx.stroke()
}

// mask：切片的填色範圍，見 maskOf
export function drawOp(ctx, op, mask) {
  const points = parsePath(op.p)
  if (op.k === 'line') drawLine(ctx, points, op.c, op.w)
  else floodFill(ctx, toPixel(points[0]), toPixel(points[1]), op.c, mask)
}

export const isSameColor = (ctx, x, y, hex) => isColorAt(ctx, toPixel(x), toPixel(y), hex)

export function renderOps(ops, ctx = createSheet(), mask) {
  clearSheet(ctx)
  for (const op of ops) drawOp(ctx, op, mask)
  return ctx
}

// ── 切片的填色範圍 ──
// 顏色填到這一片的邊緣就停，不會從中心底下漏到別的地方；多放寬幾個像素，拼起來才不會露白
const MASK_SLACK = 3
const masks = new WeakMap()
export function maskOf(piece) {
  if (!piece?.contains) return undefined
  if (!masks.has(piece)) {
    const { frame } = piece
    const unit = frame.size / CELL_PX // 一個像素在整張圖上多大
    const mask = new Uint8Array(SHEET_PX * SHEET_PX)
    for (let y = 0; y < SHEET_PX; y++) {
      for (let x = 0; x < SHEET_PX; x++) {
        if (piece.contains(frame.x + (x + 0.5 - PAD_PX) * unit, frame.y + (y + 0.5 - PAD_PX) * unit, MASK_SLACK * unit)) mask[y * SHEET_PX + x] = 1
      }
    }
    masks.set(piece, mask)
  }
  return masks.get(piece)
}
export const canFillAt = (mask, x, y) => !mask || !!mask[toPixel(y) * SHEET_PX + toPixel(x)]

// ── 拼圖 ──
// 把一塊畫到整張圖上；size = 整張圖的邊長。clip = 只畫這個形狀（座標以整張圖為 1），預設是這一塊自己的
export function drawPiece(target, sheet, { frame, clip: own }, size, clip = own) {
  target.save()
  if (clip) {
    target.beginPath()
    for (const [x, y] of clip) target.lineTo(x * size, y * size)
    target.clip()
  }
  target.drawImage(sheet.canvas, PAD_PX, PAD_PX, CELL_PX, CELL_PX, frame.x * size, frame.y * size, frame.size * size, frame.size * size)
  target.restore()
}
