// 切片的形狀：從圖的正中央往外切 N 片，把外框的長度平分，所以每片一樣大。
// 內圈（一半大小的方塊）是中心那張，外圈才是要畫的，因此每片都是 1/4 已經畫好、3/4 自己畫。
// 座標以整張圖的邊長 = 1。切 4 片剛好是四等分。

const CENTER = 0.5
const INNER = 0.5   // 中心那張占整張圖邊長的比例
const GROW = 0.002  // 拼起來時每片多露一點點，接縫才不會透出白線

// 外框上的位置：從上緣中點順時針，走一圈是 4
function pointAt(s) {
  const u = (s + 0.5 + 4) % 4
  if (u < 1) return [u, 0]
  if (u < 2) return [1, u - 1]
  return u < 3 ? [3 - u, 1] : [0, 4 - u]
}

// 某個點往外投影到外框的位置；reach = 離中心多遠（到外框是 0.5）
function project(x, y) {
  const dx = x - CENTER, dy = y - CENTER
  const reach = Math.max(Math.abs(dx), Math.abs(dy)) || 1e-9
  const px = 0.5 + dx * 0.5 / reach, py = 0.5 + dy * 0.5 / reach
  let u
  if (-dy === reach) u = px
  else if (dx === reach) u = 1 + py
  else if (dy === reach) u = 3 - px
  else u = 4 - py
  return { s: (u + 3.5) % 4, reach }
}

// 外框上從 from 走到 to，中間經過的轉角也要
function arc(from, to) {
  const corners = [0.5, 1.5, 2.5, 3.5].filter(c => c > from && c < to)
  return [from, ...corners, to].map(pointAt)
}
const shrink = points => points.map(([x, y]) => [CENTER + (x - CENTER) * INNER, CENTER + (y - CENTER) * INNER])
const ring = points => [...points, ...shrink(points).reverse()]

// 剛好裝得下這一片的正方形，不超出整張圖
function frameOf(points) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1])
  const left = Math.min(...xs), top = Math.min(...ys)
  const size = Math.max(Math.max(...xs) - left, Math.max(...ys) - top)
  return { x: Math.min(left, 1 - size), y: Math.min(top, 1 - size), size }
}

// 圖形中心（多邊形重心），放名字用
function middleOf(points) {
  let area = 0, x = 0, y = 0
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length]
    const cross = ax * by - bx * ay
    area += cross
    x += (ax + bx) * cross
    y += (ay + by) * cross
  })
  return [x / area / 3, y / area / 3]
}

// 第 i 片（共 n 片）
export function sliceShape(i, n) {
  const from = i * 4 / n, to = (i + 1) * 4 / n
  const edge = arc(from, to)
  const outline = ring(edge)
  return {
    frame: frameOf([...edge, [CENTER, CENTER]]),
    outline,                                         // 要畫的範圍
    clip: ring(arc(from - GROW, to + GROW)),         // 拼圖時裁切用
    clue: [[CENTER, CENTER], ...shrink(edge)],       // 中心那張分給這一片的 1/4
    seam: shrink(edge),                              // 和中心的交界
    label: middleOf(outline),
    // 點在不在要畫的範圍裡，邊緣放寬 slack。填色用，只能用加減乘除，各瀏覽器算出來才會一樣
    contains(x, y, slack = 0) {
      const { s, reach } = project(x, y)
      if (reach < INNER / 2 - slack || reach > 0.5 + slack) return false
      const extra = slack / (reach * 2) // 越靠近中心，同樣的距離占的角度越大
      const at = (s - from + extra + 4) % 4
      return at <= to - from + extra * 2
    },
  }
}
