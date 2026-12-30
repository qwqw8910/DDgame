// ================================================================
//  玩家身份識別 — localStorage + UUID
//
//  secret 才是「我是這個人」的證明：只在進房時送給伺服器，不能顯示或放進網址。
//  伺服器用它算出公開的 playerId（server/room/identity.js），以 join-ack 的 myPlayerId 為準；
//  這裡的 playerId 只用來接回更新前就入座的位子。
// ================================================================

const PLAYER_ID_KEY = 'udc_player_id'
const PLAYER_SECRET_KEY = 'udc_player_secret'
const NICKNAME_KEY  = 'udc_nickname'

export const PLAYER_EMOJIS = ['🦊','🐱','🐻','🐼','🐸','🦁','🐯','🦄','🐧','🐨','🦝','🐺']
export const PLAYER_COLORS = [
  'linear-gradient(135deg,#667eea,#764ba2)',
  'linear-gradient(135deg,#f093fb,#f5576c)',
  'linear-gradient(135deg,#4facfe,#00f2fe)',
  'linear-gradient(135deg,#43e97b,#38f9d7)',
  'linear-gradient(135deg,#fa709a,#fee140)',
  'linear-gradient(135deg,#a18cd1,#fbc2eb)',
  'linear-gradient(135deg,#ffecd2,#fcb69f)',
  'linear-gradient(135deg,#a1c4fd,#c2e9fb)',
  'linear-gradient(135deg,#d4fc79,#96e6a1)',
  'linear-gradient(135deg,#f6d365,#fda085)',
  'linear-gradient(135deg,#89f7fe,#66a6ff)',
  'linear-gradient(135deg,#fddb92,#d1fdff)',
]

// 用 getRandomValues 而不是 randomUUID：後者在非 https（區網試玩）不存在
function randomUuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // variant
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

// 瀏覽器禁止儲存時（例：封鎖所有 Cookie），一碰 localStorage 就會丟錯：改記在記憶體，
// 照樣能進房和重連，只是重新整理後不會記得。memory 裡只有寫不進 localStorage 的值。
const memory = new Map()

function read(key) {
  if (memory.has(key)) return memory.get(key)
  try { return localStorage.getItem(key) } catch { return null }
}
function write(key, value) {
  try {
    localStorage.setItem(key, value)
    memory.delete(key)
  } catch { memory.set(key, value) }
}
function remove(key) {
  memory.delete(key)
  try { localStorage.removeItem(key) } catch { /* 本來就沒存進去 */ }
}

function getOrCreate(key) {
  let value = read(key)
  if (!value) {
    value = randomUuid()
    write(key, value)
  }
  return value
}

// 給其他需要「這台裝置一把固定隨機鑰匙」的功能用（例：九宮格的照片圖庫）
export const getOrCreateKey = getOrCreate
export const getOrCreatePlayerId = () => getOrCreate(PLAYER_ID_KEY)
export const getOrCreatePlayerSecret = () => getOrCreate(PLAYER_SECRET_KEY)

// 主動退出房間時呼叫：丟掉舊身分，下次進房就是全新的人
export function resetPlayerId() {
  remove(PLAYER_ID_KEY)
  remove(PLAYER_SECRET_KEY)
}

export function getSavedNickname() { return read(NICKNAME_KEY) || '' }
export function saveNickname(n)    { write(NICKNAME_KEY, n) }

export function getPlayerEmoji(joinOrder) { return PLAYER_EMOJIS[joinOrder % PLAYER_EMOJIS.length] }
export function getPlayerColor(joinOrder) { return PLAYER_COLORS[joinOrder % PLAYER_COLORS.length] }

export function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}
