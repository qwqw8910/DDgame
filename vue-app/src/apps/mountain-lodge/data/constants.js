// 山中別館殺人事件 — 前端共用常數（id 與 server/mountain-lodge/gameLogic.js 對應）

// 前後端都要用的規則常數（人數範圍、各 Level 角色、秒數…）來自 server/protocol/mountain-lodge.json
import shared from '@protocol/mountain-lodge.json'

export const APP_ID = 'mountain-lodge'
// 單人試玩旗標由伺服器環境變數 LODGE_SOLO_TEST 決定；前端不持有，人數範圍一律讀 view.minPlayers / maxPlayers。
// 唯一例外：入口頁人數下拉選單可用 VITE_LODGE_SOLO_TEST 顯示 1 人房（僅供本機試玩）。
export const SOLO_SELECT = import.meta.env.VITE_LODGE_SOLO_TEST === '1'
export const MIN_PLAYERS = shared.minPlayers
export const MAX_PLAYERS = shared.maxPlayers
export const NICKNAME_MAX = shared.nicknameMax
export const REVEAL_SECONDS = shared.revealSeconds
export const VOTING_SECONDS = shared.votingSeconds
export const AFK_SECONDS = shared.afkSeconds
export const DEFAULT_DISCUSSION_SECONDS = shared.defaultDiscussionSeconds
// 各 Level 的人數範圍 [最少, 最多]
export const LEVEL_PLAYERS = Object.fromEntries(Object.entries(shared.levelPlayers).map(([k, v]) => [Number(k), v]))
// 各 Level 的特殊角色（不足的牌補客人）
export const LEVEL_ROLES = Object.fromEntries(Object.entries(shared.levelRoles).map(([k, v]) => [Number(k), v]))
// 能力發動階段：{ detective: 'discussion', lawyer: 'reveal', ... }
export const ABILITY_PHASE = shared.abilityPhase

// 圖片素材（public/mountain-lodge/，webp）
const IMG = `${import.meta.env.BASE_URL}mountain-lodge/`
export const CARD_BACK_IMG = `${IMG}cards/card-back.webp`
export const BANNER_IMG = `${IMG}bg/banner.webp`
export const PATTERN_BG_IMG = `${IMG}bg/pattern.webp`
export const LOBBY_BANNER_IMG = `${IMG}bg/lobby-banner.webp`
export const LOBBY_TEXTURE_IMGS = [1, 2, 3].map(n => `${IMG}bg/lobby-texture-${n}.webp`)

// 玩家可分配的 6 個地點
export const LOCATIONS = {
  lounge:    { name: '交誼廳', emoji: '🛋️', img: `${IMG}locations/lounge.webp` },
  gallery:   { name: '畫廊',   emoji: '🖼️', img: `${IMG}locations/gallery.webp` },
  billiards: { name: '撞球室', emoji: '🎱', img: `${IMG}locations/billiards.webp` },
  study:     { name: '書房',   emoji: '📚', img: `${IMG}locations/study.webp` },
  entrance:  { name: '玄關',   emoji: '🚪', img: `${IMG}locations/entrance.webp` },
  dining:    { name: '餐廳',   emoji: '🍽️', img: `${IMG}locations/dining.webp` },
}

// 固定在畫面中央的兩個地點
export const LODGE_ROOM_ID = 'lodge-room'
export const LODGE_ROOM = { name: '客房',   emoji: '🛏️', img: `${IMG}locations/lodge-room.webp` }
export const BOILER     = { name: '鍋爐室', emoji: '🔥', img: `${IMG}locations/boiler.webp` }

// 客人牌共 4 張：黃 2、藍 1、紅 1
export const GUEST_COLORS = {
  yellow: { name: '黃', hex: '#FBBF24', img: `${IMG}roles/guest-yellow.webp` },
  blue:   { name: '藍', hex: '#3B82F6', img: `${IMG}roles/guest-blue.webp` },
  red:    { name: '紅', hex: '#F43F5E', img: `${IMG}roles/guest-red.webp` },
}

export const ROLES = {
  killer:     { name: '殺人魔', emoji: '🔪', team: 'killer', hint: '你不能被送進鍋爐室，誤導大家！', img: `${IMG}roles/killer.webp` },
  accomplice: { name: '共犯',   emoji: '🎭', team: 'killer', hint: '幫殺人魔脫身，你不一定知道誰是殺人魔。', img: `${IMG}roles/accomplice.webp` },
  lawyer:     { name: '律師',   emoji: '⚖️', team: 'good',   hint: '開票時可公開身份，你投的那位玩家的票作廢。', ability: '公開身份，作廢你投票對象的 1 票', img: `${IMG}roles/lawyer.webp` },
  bomber:     { name: '炸彈客', emoji: '💣', team: 'bomber', hint: '你被送進鍋爐室就單獨獲勝！可以假裝殺人魔。', img: `${IMG}roles/bomber.webp` },
  merchant:   { name: '富商',   emoji: '💰', team: 'good',   hint: '開票時可公開身份，你的票算 2 票。', ability: '公開身份，自己的票算 2 票', img: `${IMG}roles/merchant.webp` },
  detective:  { name: '偵探',   emoji: '🕵️', team: 'good',   hint: '討論時可公開身份，指定一處直接進鍋爐室。', ability: '公開身份，指定一處直接結算', img: `${IMG}roles/detective.webp` },
  butler:     { name: '管家',   emoji: '🤵', team: 'good',   hint: '討論時可公開身份查看 2 張離場角色，但失去投票權。', ability: '公開身份，查看離場角色', img: `${IMG}roles/butler.webp` },
  guest:      { name: '客人',   emoji: '🧑', team: 'good',   hint: '把殺人魔送進鍋爐室！' },
}

// 角色介紹彈窗用：能力與勝利條件（顯示順序）
const ROLE_GUIDE_BASE = [
  { kind: 'killer',     ability: '可以說謊、誤導大家，把嫌疑推給別人。', win: '殺人魔沒有被送進鍋爐室。' },
  { kind: 'accomplice', ability: '不一定知道誰是殺人魔；可假扮殺人魔，或製造假嫌疑人。', win: '與殺人魔相同：殺人魔沒有進鍋爐室。' },
  { kind: 'lawyer',     ability: '開票階段可公開身份，你投票的那個地點主人，他投出的 1 票無效（投客房則沒有票可作廢）。', win: '殺人魔被送進鍋爐室。' },
  { kind: 'bomber',     ability: '裝成殺人魔，想辦法讓大家把自己關進鍋爐室。', win: '自己被送進鍋爐室，單獨獲勝，其他人的勝利條件全部失效。' },
  { kind: 'merchant',   ability: '開票階段可公開身份，自己投的票算 2 票。', win: '殺人魔被送進鍋爐室。' },
  { kind: 'detective',  ability: '討論階段可公開身份，指定其他玩家的地點或客房直接進鍋爐室，立刻結算。可以選擇不發動。', win: '殺人魔被送進鍋爐室。' },
  { kind: 'butler',     ability: '開局有 2 張角色牌蓋在鍋爐室旁。討論階段可公開身份查看（也可給大家看），但失去投票權。', win: '殺人魔被送進鍋爐室。' },
  { kind: 'guest',      ability: '沒有特殊能力。客人牌有黃 2、藍 1、紅 1，服色是找出說詞矛盾的線索。', win: '殺人魔被送進鍋爐室。' },
]

// 登場 Level 由 protocol 的 levelRoles 推算（連續區間寫成「4～8」，其餘用頓號）
function levelText(kind) {
  if (kind === 'guest') return '所有 Level'
  const lv = Object.keys(LEVEL_ROLES).map(Number).filter(l => LEVEL_ROLES[l].includes(kind)).sort((a, b) => a - b)
  if (!lv.length) return ''
  const consecutive = lv.length > 2 && lv.every((l, i) => i === 0 || l === lv[i - 1] + 1)
  return `Level ${consecutive ? `${lv[0]}～${lv[lv.length - 1]}` : lv.join('、')}`
}
export const ROLE_GUIDE = ROLE_GUIDE_BASE.map(g => ({ ...g, level: levelText(g.kind) }))

export const TEAM_NAMES ={ good: '好人陣營', killer: '殺人魔陣營', bomber: '炸彈客' }

export const DISCUSSION_CHOICES = shared.discussionChoices

export const LEVEL_CHOICES = [
  { value: 1, label: 'Level 1：殺人魔 + 客人', desc: '新手建議' },
  { value: 2, label: 'Level 2：加入共犯',      desc: '共犯會幫殺人魔說謊' },
  { value: 3, label: 'Level 3：加入律師',      desc: '律師可作廢 1 票' },
  { value: 4, label: 'Level 4：炸彈客取代共犯', desc: '炸彈客想被關進鍋爐室' },
  { value: 5, label: 'Level 5：炸彈客 + 富商',  desc: '富商可讓票變 2 票' },
  { value: 6, label: 'Level 6：炸彈客 + 偵探',  desc: '偵探可直接指定結算' },
  { value: 7, label: 'Level 7：全角色 + 管家',  desc: '2 張角色事前離場' },
  { value: 8, label: 'Level 8：進階全角色',     desc: '另有 2 張角色移出遊戲' },
].map(l => ({ ...l, players: `${LEVEL_PLAYERS[l.value][0]}–${LEVEL_PLAYERS[l.value][1]} 人` }))

// 牌面圖：客人依服色，其他依角色
export function cardImage(card) {
  if (!card) return null
  if (card.kind === 'guest') return GUEST_COLORS[card.color]?.img ?? null
  return ROLES[card.kind]?.img ?? null
}

export function cardLabel(card) {
  if (!card) return ''
  const role = ROLES[card.kind]
  if (card.kind === 'guest') return GUEST_COLORS[card.color] ? `${GUEST_COLORS[card.color].name}色${role.name}` : role.name
  return role.name
}

export function formatSeconds(total) {
  const s = Math.max(0, Math.ceil(total))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

// 傳牌閱牌倒數（實際倒數以伺服器 endsAt 為準，這裡只用於說明文字）
export const PASS_LOCK_SECONDS = shared.passLockSeconds

// 能力公開彈窗：所有「公開身份」類卡片共用，新卡片只要在這裡補一筆
export const REVEAL_POPUP_SECONDS = 4
// 「公開身份」文案的唯一來源：title / text 給彈窗，short 給列表（投票明細、回放），tone 是彈窗標題色
export const REVEAL_EVENTS = {
  lawyer: (actor, target) => ({
    title: '律師公開身份', tone: 'text-neon-cyan',
    text: target ? `${actor} 公開了律師身份，作廢 ${target} 的 1 票` : `${actor} 公開了律師身份，但沒有票可以作廢`,
    short: target ? `⚖️ ${actor} 公開了律師身份，作廢 ${target} 的 1 票` : `⚖️ ${actor} 公開了律師身份，沒有票可作廢`,
  }),
  detective: (actor, target) => ({
    title: '偵探出手', tone: 'text-neon-cyan',
    text: `${actor} 公開了偵探身份，把「${target}」直接送進鍋爐室`,
    short: `🕵️ ${actor} 公開了偵探身份，指定「${target}」`,
  }),
  butler: (actor) => ({
    title: '管家公開身份', tone: 'text-amber-300',
    text: `${actor} 公開了管家身份，查看事前離開的角色，失去投票權`,
    short: `🤵 ${actor} 公開了管家身份，查看事前離開的角色`,
  }),
  merchant: (actor) => ({
    title: '富商公開身份', tone: 'text-amber-300',
    text: `${actor} 公開了富商身份，這一票算 2 票`,
    short: `💰 ${actor} 公開了富商身份，票算 2 票`,
  }),
}
