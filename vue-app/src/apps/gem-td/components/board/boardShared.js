// ================================================================
//  甜點守衛戰 — 兩種地圖畫布（GemBoard 一般／合作、GemRingBoard 環形接力）共用的繪圖工具
//  只放「與元件狀態無關」的部分：配色、圖片快取、桌布貼圖、放塔預覽、熟練度外觀、受擊閃白、建造者外觀。
//  需要快取的都用 create* 工廠，每個元件實例各有一份（卸載後一起回收）。
// ================================================================
import { BUILDER_SKINS } from '../../data/gems.js'
import { fullPathLength } from '../../data/pathing.js'
import { recolorAccent, skinIndexOf } from '../../composables/useGemBuilderSkin.js'

export const BOARD_COLOR = Object.freeze({
  bg: '#F3EBDD', cloth: '#FFFFFF', tint: '#FBE3E8', cross: '#F5C9D3', ink: '#4A2C2A',
  path: '#D6305A', cookie: '#D9A066', cookieEdge: '#A86B3C', chip: '#6B3F26',
  // 血條（跟 gem-td.css 的 --gt-good／--gt-warn／--gt-danger 同色；Canvas 讀不到 CSS 變數，所以這裡也放一份）
  good: '#3CCB72', warn: '#F2B233', danger: '#F0506E',
  // 小地圖
  miniPath: 'rgba(214,48,90,0.55)', stone: '#C9955C', start: '#2E9E5B', end: '#E8541E', monsterDot: '#1F1A1A', white: '#FFFFFF',
})

// 圖片快取：第一次要用時開始載入，載入完成呼叫 onLoad（通常是標記重畫）；還沒好回傳 null
export function createImageCache(onLoad) {
  const images = new Map()
  return function imageOf(url) {
    let img = images.get(url)
    if (!img) {
      img = new Image()
      img.onload = onLoad
      img.src = url
      images.set(url, img)
    }
    return img.complete && img.naturalWidth ? img : null
  }
}

// 格紋桌布每幀都一樣：先畫成「一格一像素」的小圖，之後每幀一次 drawImage 放大貼上
// （關閉平滑，放大後仍是銳利的方格），取代每幀 W×H 次 fillRect。同一張 board 只畫一次
export function createClothCache() {
  let cache = null
  return function clothOf(board) {
    if (cache?.board === board) return cache.canvas
    const canvas = document.createElement('canvas')
    canvas.width = board.width
    canvas.height = board.height
    const c = canvas.getContext('2d')
    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) {
        // 直條與橫條交疊處最深
        c.fillStyle = [BOARD_COLOR.cloth, BOARD_COLOR.tint, BOARD_COLOR.cross][(x % 2) + (y % 2)]
        c.fillRect(x, y, 1, 1)
      }
    }
    cache = { board, canvas }
    return canvas
  }
}

// 放塔預覽：放在 ghost 這格之後路線變長多少、會不會封路。同一份 view、同一格只算一次
// （合作迷宮已開工的建造工作也算佔位；環形接力沒有建造者，迴圈不會跑）
export function createPathPreview() {
  let preview = { view: null, x: -1, y: -1, label: '', blocked: false }
  return function pathPreview(view, ghost) {
    if (preview.view === view && preview.x === ghost.x && preview.y === ghost.y) return preview
    const { board } = view
    const taken = new Set(view.towers.map(t => t.y * board.width + t.x))
    for (const b of view.builders ?? []) if (b.job?.started && b.job.type === 'build') taken.add(b.job.y * board.width + b.job.x)
    const now = fullPathLength(board, (x, y) => taken.has(y * board.width + x))
    const next = fullPathLength(board, (x, y) => taken.has(y * board.width + x) || (x === ghost.x && y === ghost.y))
    const blocked = next < 0
    preview = { view, x: ghost.x, y: ghost.y, blocked, label: blocked ? '封路，不能放' : `路線 ${next - now >= 0 ? '+' : ''}${next - now}` }
    return preview
  }
}

// 達到幾個熟練度門檻（門檻由小到大）；每幀每座塔都會呼叫，不建立新陣列
export function countReached(steps, kills) {
  let n = 0
  while (steps && n < steps.length && kills >= steps[n]) n++
  return n
}

// 熟練度外觀：階數越高，光暈越亮
export function drawRankGlow(c, cx, cy, cell, rank, max) {
  const t = rank / max
  const r = cell * (0.5 + 0.12 * t)
  const g = c.createRadialGradient(cx, cy, r * 0.3, cx, cy, r)
  g.addColorStop(0, `rgba(255, 214, 79, ${0.25 + 0.4 * t})`)
  g.addColorStop(1, 'rgba(255, 214, 79, 0)')
  c.fillStyle = g
  c.beginPath()
  c.arc(cx, cy, r, 0, Math.PI * 2)
  c.fill()
}

// 頂端的星依階數增加，滿階換成皇冠；(x, y) 是格子左上角
export function drawRankPips(c, x, y, cell, rank, max) {
  const cx = x + cell / 2
  if (rank >= max) {
    const w = cell * 0.46
    const h = cell * 0.26
    const left = cx - w / 2
    const top = y - cell * 0.02
    c.beginPath()
    c.moveTo(left, top + h)
    c.lineTo(left, top + h * 0.25)
    c.lineTo(left + w * 0.25, top + h * 0.6)
    c.lineTo(cx, top)
    c.lineTo(left + w * 0.75, top + h * 0.6)
    c.lineTo(left + w, top + h * 0.25)
    c.lineTo(left + w, top + h)
    c.closePath()
    c.fillStyle = '#F2B632'
    c.fill()
    c.strokeStyle = BOARD_COLOR.ink
    c.lineWidth = Math.max(1, cell * 0.05)
    c.lineJoin = 'round'
    c.stroke()
    return
  }
  const r = cell * 0.09
  const gap = r * 2.3
  const startX = cx - ((rank - 1) * gap) / 2
  const cy = y + r + cell * 0.02
  c.fillStyle = '#F2B632'
  c.strokeStyle = BOARD_COLOR.ink
  c.lineWidth = Math.max(1, cell * 0.04)
  c.lineJoin = 'round'
  for (let i = 0; i < rank; i++) {
    const px = startX + i * gap
    c.beginPath()
    for (let k = 0; k < 10; k++) {
      const rr = k % 2 ? r * 0.45 : r
      const a = -Math.PI / 2 + (k * Math.PI) / 5
      c.lineTo(px + Math.cos(a) * rr, cy + Math.sin(a) * rr)
    }
    c.closePath()
    c.fill()
    c.stroke()
  }
}

// 受擊閃白：把圖片的不透明部分染成白色，疊在原圖上（共用一張暫存畫布）
export function createFlashDrawer() {
  let flashCanvas = null
  return function drawFlash(c, img, x, y, w, h, alpha) {
    if (!flashCanvas) flashCanvas = document.createElement('canvas')
    const fw = Math.max(1, Math.ceil(w))
    const fh = Math.max(1, Math.ceil(h))
    if (flashCanvas.width !== fw || flashCanvas.height !== fh) {
      flashCanvas.width = fw
      flashCanvas.height = fh
    }
    const f = flashCanvas.getContext('2d')
    f.globalCompositeOperation = 'source-over'
    f.clearRect(0, 0, fw, fh)
    f.drawImage(img, 0, 0, fw, fh)
    f.globalCompositeOperation = 'source-atop'
    f.fillStyle = '#FFFFFF'
    f.fillRect(0, 0, fw, fh)
    c.globalAlpha = alpha
    c.drawImage(flashCanvas, x, y, w, h)
    c.globalAlpha = 1
  }
}

// 建造者外觀：第 i 位用第 i % N 款小烘焙師，帽帶與圍裙換成他的玩家色；每款×顏色只換一次，之後直接用快取的畫布
export function createBuilderSprites(imageOf) {
  const sprites = new Map()
  return function builderSprite(playerIndex, color) {
    const skin = BUILDER_SKINS[skinIndexOf(playerIndex, BUILDER_SKINS.length)]
    const base = imageOf(skin.image)
    if (!base) return null
    const key = `${skin.id}|${color}`
    let c = sprites.get(key)
    if (!c) {
      c = document.createElement('canvas')
      c.width = base.naturalWidth
      c.height = base.naturalHeight
      const g = c.getContext('2d', { willReadFrequently: true })
      g.drawImage(base, 0, 0)
      try {
        const data = g.getImageData(0, 0, c.width, c.height)
        recolorAccent(data.data, skin, color)
        g.putImageData(data, 0, 0)
      } catch { /* 讀不到像素就用原色 */ }
      sprites.set(key, c)
    }
    return c
  }
}

// 滑鼠在浮動的左欄或右欄範圍內（含卡片之間的空隙）：滾輪只捲那一欄。有處理回傳 true（地圖就不要再動）
export function scrollSidePanel(e, canvas) {
  const game = canvas?.closest('.gt-game')
  for (const [panel, scroller] of [['.gt-side', '.gt-side'], ['.gt-rail', '.gt-rail-top']]) {
    const el = game?.querySelector(panel)
    if (!el || getComputedStyle(el).position !== 'absolute') continue
    const r = el.getBoundingClientRect()
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      ;(el.matches(scroller) ? el : el.querySelector(scroller))?.scrollBy({ top: e.deltaY })
      return true
    }
  }
  return false
}
