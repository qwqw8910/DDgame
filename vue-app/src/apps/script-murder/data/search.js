// 劇本殺 — 搜證：每個地點還有多少事可以做（只用自己看得到的視圖資料算）
//   open：還沒被翻的卡數；deep：我現在可以深入調查的卡數
export const isSearching = v => v?.phase === 'act' && v.step === 'search'

export const canDeepClue = (c, myId) => !!c.text && c.deep === 'available' && (c.public || (!!myId && c.owner === myId))

export function tallyOf(v, myId, match = () => true) {
    const t = { open: 0, deep: 0 }
    if (!isSearching(v)) return t
    for (const c of v.clues ?? []) {
        if (!match(c)) continue
        if (c.available) t.open++
        else if (v.me && canDeepClue(c, myId)) t.deep++
    }
    return t
}

// 我這一幕還有東西可以查嗎？翻完、也沒有能深入的卡就沒有了
export function hasSearchLeft(v, myId) {
    const t = tallyOf(v, myId)
    return t.open + t.deep > 0
}
