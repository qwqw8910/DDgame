// 吸色：找出手指底下的顏色。原圖線索、隔壁的殘邊、自己的畫都是 canvas，由上往下找第一個有內容的

const VISIBLE = 128 // 比這透明就當作沒有，往下一層找

const dot = document.createElement('canvas')
dot.width = dot.height = 1
const ctx = dot.getContext('2d', { willReadFrequently: true })

const inside = (box, x, y) => x >= box.left && x < box.right && y >= box.top && y < box.bottom

// skip(canvas)：這一層不能吸。線索與殘邊調淡過，這裡取的是原本的顏色；沒吸到回傳 null
export function colorAt(stage, x, y, skip) {
  for (const canvas of [...stage.querySelectorAll('canvas')].reverse()) {
    const box = canvas.getBoundingClientRect()
    // 畫布比紙大一圈，超出的部分被外層裁掉，看不到就不能吸
    if (!inside(box, x, y) || !inside(canvas.parentElement.getBoundingClientRect(), x, y) || skip(canvas)) continue
    const px = Math.floor((x - box.left) / box.width * canvas.width)
    const py = Math.floor((y - box.top) / box.height * canvas.height)
    ctx.clearRect(0, 0, 1, 1)
    ctx.drawImage(canvas, px, py, 1, 1, 0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    if (a >= VISIBLE) return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`
  }
  return null
}
