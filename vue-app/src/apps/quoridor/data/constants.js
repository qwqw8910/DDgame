// 與 server/quoridor/gameLogic.js 保持一致（盤面幾何、人數）。
// 這裡只放「顯示用」的幾何與樣式；跳棋／擋板合法性一律由伺服器裁決（legalMoves 隨視圖下發）。
export const APP_ID = 'quoridor'
export const MIN_PLAYERS = 2
// 建房時帶給 server/room 的 max_players（4 人局預留）；實際開局人數由 options.players 決定
export const MAX_PLAYERS = 4

export const N = 9 // 格子邊長
export const W = 8 // 擋板交點邊長

// ── SVG 幾何（座標單位）──────────────────────────────────────
// 格 CELL、溝 GAP、外圍留 PAD；格 (r,c) 左上角 = (PAD + c*PITCH, PAD + r*PITCH)
export const CELL = 60
export const GAP = 14
export const PAD = 26
export const PITCH = CELL + GAP
export const BOARD_SIZE = N * CELL + (N - 1) * GAP + PAD * 2

export const cellPos = (r, c) => ({ x: PAD + c * PITCH, y: PAD + r * PITCH })
export const cellCenter = (r, c) => ({ x: PAD + c * PITCH + CELL / 2, y: PAD + r * PITCH + CELL / 2 })
export const cellIndex = (r, c) => r * N + c
export const cellOf = idx => ({ r: Math.floor(idx / N), c: idx % N })
export const wallIndex = (r, c) => r * W + c

// 擋板矩形：'h' 在 (r,c)-(r+1,c) 之間的溝上橫放；'v' 在 (r,c)-(r,c+1) 之間的溝上直放，長度都是 2 格
export function wallRect(o, r, c) {
  return o === 'h'
    ? { x: PAD + c * PITCH, y: PAD + r * PITCH + CELL, width: 2 * CELL + GAP, height: GAP }
    : { x: PAD + c * PITCH + CELL, y: PAD + r * PITCH, width: GAP, height: 2 * CELL + GAP }
}

// 板座標 (bx,by) → 最近的擋板交點 (r,c)（夾在 0..7）
export function nearestWall(bx, by) {
  const origin = PAD + CELL + GAP / 2
  const clamp = v => Math.min(W - 1, Math.max(0, v))
  return {
    r: clamp(Math.round((by - origin) / PITCH)),
    c: clamp(Math.round((bx - origin) / PITCH)),
  }
}

// 目標邊的色條（棋盤外圍）
export function goalBar(side) {
  const t = 6
  const off = PAD / 2 - t / 2
  const len = BOARD_SIZE - PAD * 2
  if (side === 'top') return { x: PAD, y: off, width: len, height: t }
  if (side === 'bottom') return { x: PAD, y: BOARD_SIZE - off - t, width: len, height: t }
  if (side === 'left') return { x: off, y: PAD, width: t, height: len }
  return { x: BOARD_SIZE - off - t, y: PAD, width: t, height: len }
}

// 預覽用的重疊判斷（樂觀預覽；堵路由伺服器裁決）
export function wallOverlaps(hWalls, vWalls, o, r, c) {
  const h = (rr, cc) => rr >= 0 && rr < W && cc >= 0 && cc < W && hWalls[wallIndex(rr, cc)] !== -1
  const v = (rr, cc) => rr >= 0 && rr < W && cc >= 0 && cc < W && vWalls[wallIndex(rr, cc)] !== -1
  return o === 'h'
    ? h(r, c) || v(r, c) || h(r, c - 1) || h(r, c + 1)
    : v(r, c) || h(r, c) || v(r - 1, c) || v(r + 1, c)
}

// 座位樣式：設計系統只有一個主色，所以 2 人用主色玫瑰紅＋中性墨色，
// 4 人再加既有的警告黃與次要灰；棋子上另外放暱稱首字，不單靠顏色辨識。
// class 都寫成完整字串，讓 Tailwind 掃得到。
export const SEAT_STYLES = [
  { fill: 'fill-brand', text: 'fill-on-brand', bg: 'bg-brand', ring: 'shadow-[inset_0_0_0_2px_var(--color-brand)]', soft: 'fill-brand/25', dot: 'fill-brand/60', glow: 'stroke-brand/40' },
  { fill: 'fill-ink', text: 'fill-canvas', bg: 'bg-ink', ring: 'shadow-[inset_0_0_0_2px_var(--color-ink)]', soft: 'fill-ink/25', dot: 'fill-ink/50', glow: 'stroke-ink/35' },
  { fill: 'fill-warning-ink', text: 'fill-canvas', bg: 'bg-warning-ink', ring: 'shadow-[inset_0_0_0_2px_var(--color-warning-ink)]', soft: 'fill-warning-ink/25', dot: 'fill-warning-ink/60', glow: 'stroke-warning-ink/40' },
  { fill: 'fill-ink-muted', text: 'fill-canvas', bg: 'bg-ink-muted', ring: 'shadow-[inset_0_0_0_2px_var(--color-ink-muted)]', soft: 'fill-ink-muted/25', dot: 'fill-ink-muted/60', glow: 'stroke-ink-muted/40' },
]

export const GOAL_TEXT = { top: '上緣', bottom: '下緣', left: '左緣', right: '右緣' }

export const END_REASON_TEXT = {
  resign: '對手投降',
  leave: '對手離開了房間',
  stalemate: '雙方都無路可走',
}
