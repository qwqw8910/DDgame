// 前後端都要用的常數（人數、詞與段落規則、稱號、預設設定…）來自 server/protocol/same-word.json
import shared from '@protocol/same-word.json'

export const APP_ID = 'same-word'
export const MIN_PLAYERS = shared.minPlayers
export const MAX_PLAYERS = shared.maxPlayers
export const WORD_MAX_LEN = shared.wordMaxLen
export const WORD_PATTERN = new RegExp(shared.wordPattern)
export const DEFAULT_OPTIONS = shared.defaultOptions

// 稱號圖是前端素材，名稱、emoji 與門檻在共用 JSON
const TIER_BADGES = {
  soulmates: 'badge-t1',
  telepathy: 'badge-t2',
  'in-sync': 'badge-t3',
  compatible: 'badge-t4',
  'slow-burn': 'badge-t5',
  'needs-work': 'badge-t6',
  barely: 'badge-t7',
  'near-miss': 'badge-t8',
  rivals: 'badge-enemy',
}
export const TIERS = Object.fromEntries(shared.chemistryTiers.map(({ id, emoji, title }) => [id, { id, emoji, title, badge: TIER_BADGES[id] }]))
export const tierOf = id => TIERS[id] ?? TIERS.rivals
export const badgeUrl = name => `${import.meta.env.BASE_URL}same-word/${name}.webp`

// 遊戲中先把揭曉與結算用的圖下載好，結算畫面才不會等圖或破圖
let _preloaded = false
export function preloadBadges() {
  if (_preloaded || typeof Image === 'undefined') return
  _preloaded = true
  const names = [...new Set(Object.values(TIERS).map(t => t.badge)), 'badge-unique', 'badge-outlier', 'badge-loner', 'badge-magnet', 'fx-broken', 'fx-crown', 'fx-heart', 'fx-sparkle', 'fx-thread']
  for (const n of names) { const img = new Image(); img.decoding = 'async'; img.src = badgeUrl(n) }
}

// 同詞群組配色（循環使用）。遊戲內容色，非介面色：不跟著主題 token 走
export const GROUP_COLORS = ['#FB7185', '#FBBF24', '#34D399', '#60A5FA', '#A78BFA', '#F472B6']

// 同詞比例 → 熱力圖底色
export function heatColor(value) {
  const a = (0.12 + (value / 100) * 0.78).toFixed(2)
  return `rgba(251,113,133,${a})`
}

export const TIMER_PRESETS = [20, 30, 45, 60]
export const REVEAL_PRESETS = [5, 10, 15]
export const ROUND_PRESETS = [3, 5, 7, 10]
export const REACTIONS = shared.reactions
export const CONVERGE_POINTS = shared.convergePoints
export const CONVERGE_MAX = shared.convergePoints.length
export const CHAIN_ROUNDS = shared.chainRounds
export const ALL_SAME_BONUS = shared.allSameBonus

// 與伺服器 core.normalizeWord 相同的轉換：去頭尾空白、全形英文與數字轉半形（保留大小寫）
export function normalizeWord(raw) {
  return String(raw ?? '').trim().replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
}

export function checkWord(raw) {
  const w = normalizeWord(raw)
  if (!w) return '請輸入一個詞'
  if (w.length > WORD_MAX_LEN) return `最多 ${WORD_MAX_LEN} 個字`
  if (!WORD_PATTERN.test(w)) return '請輸入中文、英文或數字'
  return ''
}

export const MODE_CHOICES = [
  { id: 'prompts', emoji: '📝', title: '題目模式', desc: '每題一個新題目，比誰跟別人想得一樣，最後有合作終局' },
  { id: 'chain', emoji: '🔗', title: '接龍模式', desc: '只有第 1 輪有題目，之後看大家的詞一路往中間靠，共 6 輪' },
  { id: 'relay', emoji: '💬', title: '接句模式', desc: '輪流快速接三個字，只看得到上一段，最後揭曉整段話' },
]

// ── 接句模式 ────────────────────────────────────────────────────
export const SEGMENT_LEN = shared.segmentLen
export const SEGMENT_PUNCT = shared.segmentPunct
export const RELAY_MAX_SEGMENTS = shared.relayMaxSegments
export const TURN_PRESETS = [5, 8, 10, 15]
export const LAP_PRESETS = [1, 2, 3, 4]

// 去空白、半形標點轉全形；回傳 { text, count }，count 是不含標點的字數
export function readSegment(raw) {
  const text = String(raw ?? '').replace(/\s+/g, '')
    .replace(/,/g, '，').replace(/\?/g, '？').replace(/!/g, '！').replace(/~/g, '～')
  const count = [...text].filter(c => !SEGMENT_PUNCT.includes(c)).length
  return { text, count }
}

export function checkSegment(raw) {
  const { text, count } = readSegment(raw)
  if (!count) return `請寫 ${SEGMENT_LEN} 個字`
  if (count !== SEGMENT_LEN) return `要剛好 ${SEGMENT_LEN} 個字（現在 ${count} 個，標點不算）`
  if (![...text].every(c => SEGMENT_PUNCT.includes(c) || /^[一-鿿A-Za-z0-9Ａ-Ｚａ-ｚ０-９]$/.test(c))) return '只能用中文、英文或數字'
  return ''
}

// 頂列進度與揭曉卡片上的輪次標籤
export function roundLabel(view) {
  const revealed = view.phase === 'revealed'
  const last = view.rounds[view.rounds.length - 1]
  if ((revealed ? last.kind : view.kind) === 'converge') return `終局挑戰 第 ${revealed ? last.attempt : view.attempt} 次`
  if (view.options.mode === 'chain') return `接龍 第 ${view.promptIndex} / ${view.promptTotal} 輪`
  return `第 ${view.promptIndex} / ${view.promptTotal} 題`
}

// 倒數急迫程度：剩 30% 以內提醒、剩 15% 或 3 秒以內告急（依比例，短倒數才不會全程紅色）
export function timerUrgency(seconds, total) {
  if (seconds / total <= 0.15 || Math.ceil(seconds) <= 3) return 'danger'
  return seconds / total <= 0.3 ? 'warn' : 'normal'
}
