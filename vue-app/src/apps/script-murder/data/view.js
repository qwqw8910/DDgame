// 劇本殺 — 從視圖（sm:state）取常用資料；元件與 composable 都用這裡的，不要各自重寫
// 視圖有哪些欄位見 server/script-murder/view.js

import { STEP_LABELS } from './constants.js'

// 遊戲進行中（讀手冊到最終指認）
export const isPlaying = phase => ['reading', 'act', 'vote'].includes(phase)

export const findRole = (view, roleId) => view?.script?.roles?.find(r => r.id === roleId) ?? null
export const roleName = (view, roleId) => findRole(view, roleId)?.name ?? ''
export const suspectsOf = view => (view?.script?.roles ?? []).filter(r => r.suspect)

// 幕名：「第一幕：命案現場」→「第一幕」
export const actShortTitle = (view, i) => view?.script?.acts?.[i]?.title.split('：')[0] ?? ''

// 最後一幕的自由討論：討論完就要最終指認，畫面上叫「最後討論」
export const isLastDiscuss = view => view?.phase === 'act' && view.step === 'discuss' && view.actIndex === view.script?.acts?.length - 1

// 目前步驟的名稱；序幕的「劇情與必說」只有輪流自我介紹
export function stepLabel(view) {
    if (view?.actIndex === 0 && view.step === 'brief') return '自我介紹'
    return isLastDiscuss(view) ? '最後討論' : STEP_LABELS[view?.step] ?? ''
}

// 頂列的進度文字；大廳不顯示
export function progressText(view) {
    if (!view || view.phase === 'lobby') return ''
    if (view.phase === 'act') return `${actShortTitle(view, view.actIndex)}・${stepLabel(view)}`
    return { reading: '閱讀手冊', vote: '最終指認' }[view.phase] ?? '真相'
}

// 劇情與必說進行到的項目：{ kind: 'narration' | 'clue' | 'speak', … }；不在這個步驟時是 null
export const briefItemOf = view => view?.brief?.items?.[view.brief.idx] ?? null
export function isMyTurn(view, myId) {
    const it = briefItemOf(view)
    return it?.kind === 'speak' && !!myId && it.playerId === myId
}

// 正在投票：階段投票或最終指認；mustVote＝我是玩家而且還沒投
export const isPollStep = view => view?.phase === 'act' && view.step === 'poll'
export const isVoting = view => view?.phase === 'vote' || isPollStep(view)
export const mustVote = view => isVoting(view) && !!view.me && !(view.phase === 'vote' ? view.me.vote : view.me.poll)

// 倒數：剩幾秒（不倒數時是 null）、顯示成 m:ss；剩 HURRY_SEC 秒以內變成實心色塊（SmTimer.vue）
export const HURRY_SEC = 30
export const secondsLeft = (endsAt, now) => (endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : null)
export const clockText = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

// 發給我的記憶（想起來的事）：不是搜到的線索，劇情、線索分頁都自己獨立一塊
export const isMyMemory = (clue, myId) => clue.kind === 'memory' && !!clue.text && !!myId && clue.owner === myId

// 某位玩家這一幕要說的必說（序幕只有自我介紹，沒有必說）
export function mustSayNow(view) {
    if (view?.phase !== 'act' || view.actIndex < 1) return []
    return view.me?.book?.mustSay?.[view.actIndex] ?? []
}
