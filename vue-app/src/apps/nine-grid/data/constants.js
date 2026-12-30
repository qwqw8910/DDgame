import protocol from '@protocol/nine-grid.json'

export const APP_ID = 'nine-grid'
export const TITLE = '九宮格失控修復'
export const { minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, stripBase: STRIP_BASE, photo: PHOTO_LIMITS, revealMs: REVEAL_MS, noteChars: NOTE_CHARS } = protocol

// icon：總頒獎視窗（shared/PartyAwards）用；畫面上的獎項用 NgIcon，名稱同 id
const AWARD_ICONS = { evil: '😈', saver: '🔧', ai: '🤖' }
export const AWARDS = protocol.awards.map(a => ({ ...a, icon: AWARD_ICONS[a.id] }))

// 玩法；id 和伺服器的 options.layout 相同
export const LAYOUTS = [
  { id: 'grid', name: '九宮格', desc: '輪流補 8 格，休息的人寫說明' },
  { id: 'slices', name: '切片', desc: '幾個人切幾片，全員一起畫' },
]

export const RULES = [
  '題目是一整張圖，可以是大家上傳的圖片。每人先畫一張的正中央那一塊，不是畫完整張。',
  '之後大家補外圍，只看得到隔壁的邊邊。幾個人玩就修幾張圖。',
  '九宮格：輪流補 8 格，休息的人看下一張原圖，寫一句說明給畫的人。',
  '切片：幾個人就切幾片，全員一起畫，沒有人休息。',
  '拼起來後看回放、對比原圖，再選出帶歪的人和圓場的人。',
]
