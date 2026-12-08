// 房間頁的組合函式：固定各 composable 的建立順序（後面的會用到前面的 ref），
// 回傳單一 context 並 provide 給子元件（子元件用 useLodgeContext() 取用，不必一路傳 props）。
//   順序：視圖衍生 → 公開身份佇列 → 音效／提示 → 操作 → 備忘錄
import { ref, watch, provide, inject } from 'vue'
import { useLodgeView } from './useLodgeView.js'
import { useRevealQueue } from './useRevealQueue.js'
import { useLodgeCues } from './useLodgeCues.js'
import { useLodgeActions } from './useLodgeActions.js'
import { useLodgeNotes } from './useLodgeNotes.js'

const LODGE_KEY = Symbol('lodge-room')

/**
 * @param {object} api         useMountainLodge() 的回傳值
 * @param {Function} showToast useToast 的 showToast
 * @param {Function} confirm   useConfirm()
 */
export function useLodgeRoom({ api, showToast, confirm }) {
    const { state, roomState } = api

    const game = useLodgeView({ state, roomState })
    const { phase, view } = game

    const showReplay = ref(false)
    watch(phase, p => { if (p !== 'result') showReplay.value = false })

    const { revealEvent, nextReveal } = useRevealQueue(game)
    const { revealDelayOf, phaseBanner } = useLodgeCues({ ...game, roomState, revealEvent, showToast })
    const actions = useLodgeActions({
        ...game, state, confirm,
        keepCard: api.keepCard, vote: api.vote, revealAbility: api.revealAbility,
    })
    const { guard } = actions

    // 其餘會送出事件的動作也統一走 guard（送出中不重複送）
    const send = {
        autoPlay: () => guard(api.autoPlay),
        endDiscussion: () => guard(api.endDiscussion),
        readyToVote: () => guard(api.readyToVote),
        forceResult: () => guard(api.forceResult),
        playAgain: () => guard(api.playAgain),
        showAside: () => guard(api.showAside),
    }

    const { showNotes, notes } = useLodgeNotes({ view, roomState })

    const ctx = {
        ...game, ...actions, ...send,
        roomState, state,
        revealEvent, nextReveal, revealDelayOf, phaseBanner,
        showReplay, showNotes, notes,
    }
    provide(LODGE_KEY, ctx)
    return ctx
}

export function useLodgeContext() {
    const ctx = inject(LODGE_KEY, null)
    if (!ctx) throw new Error('useLodgeContext 必須在 useLodgeRoom 所在頁面的子元件內使用')
    return ctx
}
