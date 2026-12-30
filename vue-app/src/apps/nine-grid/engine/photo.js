// 單機試畫用的照片：在瀏覽器裡裁成正方形，存成 data URL（不上傳）
// 多人版會改用 shared/ 的壓縮模組，並讓玩家自己調整裁切範圍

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
