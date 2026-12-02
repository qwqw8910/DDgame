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
