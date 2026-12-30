// 單機試畫用的照片：在瀏覽器裡裁成正方形，存成 data URL（不上傳）
// 多人版會改用 shared/ 的壓縮模組，並讓玩家自己調整裁切範圍

import { CELL_PX, PAD_PX, createSheet } from './render.js'

const SIZE = 720

export async function loadSquarePhoto(file) {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  canvas.getContext('2d').drawImage(bitmap,
    (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.8)
}

// 原圖在 frame 範圍裡的那一塊，畫成和筆跡一樣大的紙，畫外圍的人拿它當線索
export async function photoSheet(src, frame) {
  const img = new Image()
  img.src = src
  await img.decode()
  const sheet = createSheet()
  sheet.drawImage(img, frame.x * img.width, frame.y * img.height, frame.size * img.width, frame.size * img.height,
    PAD_PX, PAD_PX, CELL_PX, CELL_PX)
  return sheet
}
