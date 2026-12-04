// 月夜村莊（狼人殺）— 前端共用常數（id 與 server/werewolf/gameLogic.js 對應）
// 規則與設計：docs/werewolf-spec.md

export const APP_ID = 'werewolf'
export const MIN_SIZE = 6
export const MAX_SIZE = 12
export const BOARD_SIZES = [6, 7, 8, 9, 10, 11, 12]

// 依人數自動配置的板子（與 server BOARDS 同步，僅用於大廳說明；實際配置以伺服器為準）
export const BOARDS = {
  6:  { name: '新手局', roles: { wolf: 2, seer: 1, witch: 1, villager: 2 } },
  7:  { name: '入門局', roles: { wolf: 2, seer: 1, witch: 1, hunter: 1, villager: 2 } },
  8:  { name: '進階局', roles: { wolf: 3, seer: 1, witch: 1, hunter: 1, villager: 2 } },
  9:  { name: '標準局', roles: { wolf: 3, seer: 1, witch: 1, hunter: 1, prankster: 1, villager: 2 } },
  10: { name: '豐富局', roles: { wolf: 3, seer: 1, witch: 1, hunter: 1, guard: 1, prankster: 1, villager: 2 } },
  11: { name: '熱鬧局', roles: { wolf: 4, seer: 1, witch: 1, hunter: 1, guard: 1, prankster: 1, villager: 2 } },
  12: { name: '完整局', roles: { wolf: 4, seer: 1, witch: 1, hunter: 1, guard: 1, prankster: 1, villager: 3 } },
}

export const ROLES = {
  wolf:     { name: '狼人',   team: 'wolf', hint: '夜晚與同伴選一人擊殺；白天假裝好人，別被放逐。' },
  villager: { name: '平民',   team: 'good', hint: '沒有特殊能力，靠發言與投票找出狼人。' },
  seer:     { name: '預言家', team: 'good', hint: '每晚查驗一人，得知他是好人還是狼人。' },
  witch:    { name: '女巫',   team: 'good', hint: '一瓶解藥救人、一瓶毒藥殺人，同一晚只能用一瓶。' },
  hunter:   { name: '獵人',   team: 'good', hint: '被殺或被放逐時可開槍帶走一人（被毒殺不能開槍）。' },
  guard:    { name: '守衛',   team: 'good', hint: '每晚守護一人免於狼刀，不能連續兩晚守同一人。' },
  prankster: { name: '搗亂者', team: 'good', hint: '發牌時指定一人，並寫下他發言時必須自然說出的一句話；不能被發現。你死了，這句話就不用說了。' },
}
// 任務卡（給沒玩過的人看）：每個角色固定同樣的欄位、長度相近，旁人無法從閱讀時間猜身份
export const ROLE_GUIDE = {
  wolf: {
    night: '和同伴討論，點一個座位提名今晚要殺的人。',
    day: '假裝自己是好人，把大家的懷疑引到別人身上。',
    warn: '別太護著同伴，也別說出只有狼人才知道的事。',
  },
  villager: {
    night: '沒有行動。關麥等天亮，可以猜猜誰會出局。',
    day: '聽大家發言，說出你懷疑誰、為什麼，再投票。',
    warn: '沒頭緒可以直接說，不要亂編自己的身份。',
  },
  seer: {
    night: '點一個座位按「查驗」，得知他是好人還是狼人。',
    day: '決定要不要公開身份和查驗結果，帶大家投狼。',
    warn: '一旦公開身份，狼人晚上很可能來殺你。',
  },
  witch: {
    night: '看誰被襲擊，可用解藥救他，或用毒藥殺一人。',
    day: '聽大家發言找狼人，用藥的事不一定要說出來。',
    warn: '解藥和毒藥整局各一瓶；只有第一晚能救自己。',
  },
  hunter: {
    night: '沒有行動。關麥等天亮，可以猜猜誰會出局。',
    day: '正常發言投票；被放逐或被狼殺時可開槍帶走一人。',
    warn: '被毒殺不能開槍；打到好人會讓狼人更有利。',
  },
  guard: {
    night: '點一個座位按「守護」，他今晚不會被狼人殺死。',
    day: '聽大家發言找狼人，小心不要太早表明身份。',
    warn: '不能連兩晚守同一人；和解藥同時保護，他會死。',
  },
  prankster: {
    night: '沒有行動。關麥等天亮，可以猜猜誰會出局。',
    day: '你指定的人發言時，聽他有沒有說出台詞再表態。',
    warn: '表態結果全場看得到；你出局後任務就失效。',
  },
}

// 任務卡的「怎麼贏」：winMode 是伺服器實際採用的模式（edge 屠邊 / city 屠城）
export function winGoal(team, winMode) {
  if (team !== 'wolf') return '把狼人全部趕出局（投票、毒藥或獵人開槍都算）。'
  return winMode === 'city' ? '和同伴一起，讓所有好人都出局。' : '讓神職（預言家、女巫、獵人、守衛）或平民（含搗亂者）其中一邊全部出局。'
}

// 夜晚回合（id 與 server NIGHT_ORDER 的 step 對應）：像法官喊話一樣告訴所有人現在輪到誰
export const NIGHT_STEPS = {
  guard:  { name: '守衛',   doing: '選一個人保護' },
  wolves: { name: '狼人',   doing: '商量要攻擊誰' },
  witch:  { name: '女巫',   doing: '決定要不要用藥' },
  seer:   { name: '預言家', doing: '查驗一個人的身份' },
}

// 角色顯示順序
export const ROLE_ORDER = ['wolf', 'seer', 'witch', 'hunter', 'guard', 'prankster', 'villager']
export const PRANK_TEXT_MAX = 20

export const TEAM_NAMES = { good: '好人陣營', wolf: '狼人陣營' }

export const CAUSE_LABELS = {
  night: '昨夜出局',
  wolves: '被狼人殺死',
  poison: '被毒殺',
  exile: '被放逐',
  shot: '被獵人帶走',
  left: '離開了遊戲',
}

export const REASON_LABELS = {
  'wolves-out': '所有狼人都出局了',
  'gods-out': '所有神職都出局了（屠邊）',
  'villagers-out': '所有平民都出局了（屠邊）',
  'all-good-out': '所有好人都出局了（屠城）',
}

export const WIN_MODE_LABELS = {
  auto: '自動（6 人屠城、7 人以上屠邊）',
  edge: '屠邊（神職或平民任一方全滅）',
  city: '屠城（好人全滅）',
}

export const PHASE_LABELS = {
  lobby: '等待中', dealing: '發牌', night: '夜晚', dawn: '天亮了', lastwords: '遺言',
  hunter: '獵人開槍', speak: '輪流發言', pk: 'PK 發言', vote: '投票放逐', exile: '放逐結果', finished: '結算',
}

export const SPEAK_CHOICES = [30, 60, 90, 120, 180]
export const NIGHT_STEP_CHOICES = [15, 20, 30]

export function formatSeconds(total) {
  const s = Math.max(0, Math.ceil(total))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
