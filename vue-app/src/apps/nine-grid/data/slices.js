// 切片的形狀：從圖的正中央往外切 N 片，把外框的長度平分，所以每片一樣大。
// 內圈的方塊是看得到的原圖，外圈才是要畫的。
// 座標以整張圖的邊長 = 1。切 4 片剛好是四等分。

const CENTER = 0.5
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
  const corners = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5].filter(c => c > from && c < to)
  return [from, ...corners, to].map(pointAt)
}
const shrink = (points, inner) => points.map(([x, y]) => [CENTER + (x - CENTER) * inner, CENTER + (y - CENTER) * inner])
const ring = (points, inner) => [...points, ...shrink(points, inner).reverse()]

// 剛好裝得下這一片的正方形，不超出整張圖
function frameOf(points) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1])
  const left = Math.min(...xs), top = Math.min(...ys)
  const size = Math.max(Math.max(...xs) - left, Math.max(...ys) - top)
  return { x: Math.min(left, 1 - size), y: Math.min(top, 1 - size), size }
}

// 放名字的位置：這一片的正中間、內圈和外框的中間。不用重心，兩片時重心會落在中心那張附近
function middleOf(from, to, inner) {
  return pointAt((from + to) / 2).map(v => CENTER + (v - CENTER) * (1 + inner) / 2)
}

// 第 i 片（共 n 片）；inner = 內圈邊長，turn = 從哪裡開始切（外框一圈是 4，0 = 上緣中點）
export function sliceShape(i, n, inner, turn) {
  const from = (i * 4 / n + turn) % 4, to = from + 4 / n
  const edge = arc(from, to)
  const outline = ring(edge, inner)
  return {
    frame: frameOf([...edge, [CENTER, CENTER]]),
    outline,                                         // 要畫的範圍
    clip: ring(arc(from - GROW, to + GROW), inner),         // 拼圖時裁切用
    clue: [[CENTER, CENTER], ...shrink(edge, inner)], // 原圖分給這一片的部分
    seam: shrink(edge, inner),                       // 和中心的交界
    label: middleOf(from, to, inner),
    // 點在不在要畫的範圍裡，邊緣放寬 slack。填色用，只能用加減乘除，各瀏覽器算出來才會一樣
    contains(x, y, slack = 0) {
      const { s, reach } = project(x, y)
      if (reach < inner / 2 - slack || reach > 0.5 + slack) return false
      const extra = slack / (reach * 2) // 越靠近中心，同樣的距離占的角度越大
      const at = (s - from + extra + 4) % 4
      return at <= to - from + extra * 2
    },
  }
}
