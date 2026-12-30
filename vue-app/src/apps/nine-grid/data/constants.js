import protocol from '@protocol/nine-grid.json'

export const APP_ID = 'nine-grid'
export const TITLE = '九宮格失控修復'
export const {
  minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, stripBase: STRIP_BASE, slicePercent: SLICE_PERCENT,
  photo: PHOTO_LIMITS, revealMs: REVEAL_MS, drawSeconds: DRAW_SECONDS, speeds: SPEEDS, samples: SAMPLES,
} = protocol

// 內建圖片的網址；檔案在 public/nine-grid/
export const sampleSrc = id => `${import.meta.env.BASE_URL}nine-grid/${id}.webp`

// icon：總頒獎視窗（shared/PartyAwards）用；畫面上的獎項用 NgIcon，名稱同 id
const AWARD_ICONS = { evil: '😈', saver: '🔧', ai: '🤖' }
export const AWARDS = protocol.awards.map(a => ({ ...a, icon: AWARD_ICONS[a.id] }))

// 玩法；id 和伺服器的 options.layout 相同
export const LAYOUTS = [
  { id: 'grid', name: '九宮格', desc: '每人畫 8 格外圍和 1 格中間' },
  { id: 'slices', name: '切片', desc: '人越少畫越快，每片比較大' },
]

// 這個玩法和速度，外圍每塊與中間各幾秒、全部用滿要幾分鐘
export function drawPlan({ layout, speed }, players) {
  const { scale } = SPEEDS.find(s => s.id === speed)
  const outer = DRAW_SECONDS[layout === 'slices' ? 'slice' : 'cell'] * scale
  const center = DRAW_SECONDS.center * scale
  const rounds = layout === 'slices' ? Math.max(MIN_PLAYERS, players) - 1 : 8
  return { outer, center, minutes: Math.ceil((rounds * outer + center) / 60) }
}

export const RULES = [
  '題目是大家上傳的圖片，不夠時用內建的名畫。幾個人玩就修幾張圖。',
  '先畫外圍：自己那塊是空白的，照著旁邊露出來的原圖接著畫。',
  '最後畫中間：原圖拿掉，你會拿到一張自己沒畫過的圖，只看四周的邊把中間補起來。',
  '每一輪全員一起畫，沒有人休息，也沒有人能一次看到整張原圖。',
  '全部畫完再一張一張揭曉：看回放、對比原圖，選出帶歪的人和圓場的人。',
]
