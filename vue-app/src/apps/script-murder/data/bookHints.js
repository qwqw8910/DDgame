// 劇本殺 — 角色手冊每段的「能不能說」標籤與註解（所有劇本共用）
// 劇本可在 role.book.hints 以段落 key 覆寫註解文字，例如 { "intro": "…" }；標籤等級不開放覆寫，以免和規則不一致

// 標籤等級：樣式由淡到強，「不能說」用警示色
export const SAY_LEVELS = {
    must: { label: '一定要說', cls: 'bg-brand text-on-brand' },
    open: { label: '可以說', cls: 'text-ink-muted shadow-[inset_0_0_0_1px_var(--color-hairline)]' },
    ask: { label: '討論時用', cls: 'text-ink-muted shadow-[inset_0_0_0_1px_var(--color-hairline)]' },
    choose: { label: '自己決定', cls: 'text-ink-muted shadow-[inset_0_0_0_1px_var(--color-hairline)]' },
    secret: { label: '不能說', cls: 'text-danger-ink shadow-[inset_0_0_0_1px_var(--color-danger-ink)]' },
}

// 段落 key → 標籤等級、標籤文字（可比等級名稱更具體）、註解；killer 版本只有知道自己是兇手的人看得到
const SECTION_HINTS = {
    must: { level: 'must', note: '用自己的話講出重點，不要照著唸' },
    cues: { level: 'secret', label: '只給你看', note: '照著做就好，不要唸出來' },
    intro: { level: 'open', label: '身分可以說', note: '名字和身分可以公開；其他內容自己判斷要說多少' },
    secret: { level: 'secret', note: '守住它。被物證逼到時，再決定怎麼解釋' },
    know: { level: 'choose', note: '可以說，什麼時候說、說多少由你決定' },
    ability: { level: 'open', note: '大家都知道你有這些能力' },
    mem: {
        level: 'choose',
        note: '必說以外的部分可以不說、只說一半，但不能說和記憶相反的話',
        killerNote: '你可以說謊，但謊話被物證戳破會非常致命',
    },
    adv: { level: 'secret', note: '只給你看的策略，不要說出來' },
    goal: { level: 'open', note: '勝負規則是公開的', killerLevel: 'secret', killerNote: '說出來等於亮底牌' },
    dig: { level: 'ask', note: '拿去問人，或用來懷疑別人。用自己的話說，小心別說溜嘴' },
}

/**
 * @param {string} key      段落 key（must1、must2… 一律視為 must）
 * @param {boolean} killer  是否為兇手
 * @param {object} overrides 劇本提供的註解覆寫（book.hints）
 */
export function sectionHint(key, killer, overrides = {}) {
    const base = key.startsWith('must') ? 'must' : key
    const h = SECTION_HINTS[base]
    if (!h) return null
    const level = SAY_LEVELS[(killer ? h.killerLevel : null) ?? h.level]
    return {
        label: h.label ?? level.label,
        cls: level.cls,
        note: overrides[base] ?? (killer ? h.killerNote : null) ?? h.note,
    }
}

// 規則彈窗裡的標籤說明
export const SAY_LEGEND = [
    { level: 'must', text: '這一幕一定要說出來，用自己的話講就好。' },
    { level: 'open', text: '可以公開，例如你的名字和身分。' },
    { level: 'ask', text: '討論時拿去問人，或用來懷疑別人。怎麼用、什麼時候用由你決定。' },
    { level: 'choose', text: '可以說、可以不說、可以只說一半，時機自己拿捏。' },
    { level: 'secret', text: '只給你自己看，說出來會害到你。' },
]
