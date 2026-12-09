// 月夜村莊 — 角色外觀（動物 × 顏色）。id 必須與 server/werewolf/gameLogic.js 的 LOOK_ANIMALS / LOOK_COLORS 同一份清單。
// 這個檔案不依賴 three.js，大廳選擇器與 3D 營火共用。

export const ANIMALS = [
    { id: 'fox', name: '狐狸' },
    { id: 'cat', name: '貓咪' },
    { id: 'bear', name: '小熊' },
    { id: 'rabbit', name: '兔子' },
    { id: 'panda', name: '熊貓' },
    { id: 'shiba', name: '柴犬' },
]

export const COLORS = [
    { id: 'amber', name: '琥珀', hex: '#E8873A' },
    { id: 'cream', name: '奶油', hex: '#F1E3C4' },
    { id: 'ash', name: '灰霧', hex: '#9AA3AD' },
    { id: 'cocoa', name: '可可', hex: '#7A5236' },
    { id: 'rose', name: '玫瑰', hex: '#E58FA6' },
    { id: 'sky', name: '天空', hex: '#6FB3E0' },
    { id: 'mint', name: '薄荷', hex: '#7FCFA6' },
    { id: 'lilac', name: '紫藤', hex: '#B79AE0' },
]

export const COLOR_HEX = Object.fromEntries(COLORS.map(c => [c.id, c.hex]))
export const animalName = id => ANIMALS.find(a => a.id === id)?.name ?? ''
export const colorName = id => COLORS.find(c => c.id === id)?.name ?? ''
export const isLook = l => !!l && ANIMALS.some(a => a.id === l.animal) && COLORS.some(c => c.id === l.color)

// 沒有外觀資料時（舊版伺服器、剛開局）依座位號自動分配：輪流換動物，滿一輪才換顏色
export function autoLook(seatNo) {
    const i = Math.max(0, (seatNo || 1) - 1)
    return { animal: ANIMALS[i % ANIMALS.length].id, color: COLORS[Math.floor(i / ANIMALS.length) % COLORS.length].id }
}

// ── 我的選擇（存在這台裝置）────────────────────────────────────────
const KEY = 'ww-look'
export function loadSavedLook() {
    try {
        const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
        return isLook(v) ? { animal: v.animal, color: v.color } : null
    } catch { return null }
}
export function saveLook(look) {
    try { localStorage.setItem(KEY, JSON.stringify(look)) } catch { /* 略過 */ }
}
