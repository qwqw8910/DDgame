// 月夜村莊 3D 營火 — 互動（動作、丟東西、添柴）的共用清單。名稱與冷卻要和 server/werewolf/interactions.js 一致。
// 注意：這裡叫「互動」，和「搗亂者」（prank）是兩回事，命名與樣式都刻意分開。

export const EMOTES = [
    { id: 'raise', label: '舉手', icon: '✋' },
    { id: 'point', label: '指人', icon: '👉', needsTarget: true },
    { id: 'slam', label: '拍桌', icon: '👊' },
    { id: 'shrug', label: '聳肩', icon: '🤷' },
    { id: 'laugh', label: '大笑', icon: '😆' },
]
// 狼人夜晚睜眼時只比這三個（點頭、搖頭、指人）
export const WOLF_EMOTES = [
    { id: 'nod', label: '點頭', icon: '🙆' },
    { id: 'shake', label: '搖頭', icon: '🙅' },
    { id: 'point', label: '指人', icon: '👉', needsTarget: true },
]
export const ITEMS = [
    { id: 'tomato', label: '番茄', icon: '🍅' },
    { id: 'slipper', label: '拖鞋', icon: '🩴' },
    { id: 'flower', label: '花', icon: '🌸' },
]
export const EMOTE_ICON = Object.fromEntries([...EMOTES, ...WOLF_EMOTES].map(e => [e.id, e.icon]))
export const ITEM_ICON = Object.fromEntries(ITEMS.map(i => [i.id, i.icon]))

// 前端冷卻（只是體驗：真正的冷卻在後端）
export const COOLDOWN_MS = { emote: 2000, throw: 5000, fuel: 10000 }
// 幽靈夜視標記：誰選了誰（不含查驗結果）
export const PICK_ICON = { kill: '🗡️', check: '🔍', save: '💊', poison: '🧪', guard: '🛡️' }
// 圖例（幽靈面板用）。🐺 是狼身份、不拿來當「被選中」的標記，避免被誤讀成「這個人是狼」；👁️ 表示「正在睜眼」
export const GHOST_LEGEND = [
    { icon: '👁️', label: '正在睜眼' }, { icon: '🗡️', label: '狼刀' }, { icon: '🔍', label: '查驗' },
    { icon: '💊', label: '解藥' }, { icon: '🧪', label: '毒藥' }, { icon: '🛡️', label: '守護' },
]
export const PICK_LABEL = { kill: '狼刀', check: '查驗', save: '解藥', poison: '毒藥', guard: '守護' }
export const THROW_MODE_LABELS = { all: '可以丟', 'no-speaker': '不能丟正在發言的人', off: '整場關閉' }
