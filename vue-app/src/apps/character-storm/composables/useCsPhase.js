// 由遊戲狀態推出畫面要用的階段資訊：目前階段、猜題者是誰、倒數、給螢幕閱讀器的文字
import { computed } from 'vue'
import { GAME_PHASES } from '../data/phases.js'
import { GAME_TIMER_SECONDS } from './csState.js'

const HINT_PHASES = ['round1', 'round2']
const ANSWER_PHASES = ['round1-result', 'round2-result']

export function useCsPhase({ state, roomState, playersWithRoles }) {
    const isGamePhase = computed(() => GAME_PHASES.includes(state.status))
    const isHintPhase = computed(() => HINT_PHASES.includes(state.status))
    const isAnswerPhase = computed(() => ANSWER_PHASES.includes(state.status))
    // 後端房間欄位為 max_players（snake_case）
    const maxPlayers = computed(() => roomState.room?.max_players ?? roomState.room?.maxPlayers ?? 0)

    function isPlayerGuesser(player) {
        if (state.currentGuesserPlayerId) return player.id === state.currentGuesserPlayerId
        return player.role === 'guesser'
    }
    const currentGuesserName = computed(() => {
        const list = playersWithRoles.value
        const guesser = list.find(p => p.id === state.currentGuesserPlayerId) || list.find(p => p.role === 'guesser')
        return guesser?.nickname || '尚未分配'
    })

    // 猜題倒數與提示階段共用伺服器倒數（重連後不會從頭算）
    const guessTimer = computed(() => (isAnswerPhase.value ? state.timerRemaining : GAME_TIMER_SECONDS))
    // 目前顯示的計時器數值；空字串＝這個階段不計時
    const activeTimer = computed(() => (isHintPhase.value || isAnswerPhase.value ? state.timerRemaining : ''))

    const liveStatusText = computed(() => {
        if (state.loading) return state.loadingText || '連線中'
        if (!roomState.room) return ''
        if (state.status === 'waiting') return `目前 ${playersWithRoles.value.length} 人，等待遊戲開始`
        if (isHintPhase.value) return `提示階段，剩餘 ${state.timerRemaining} 秒`
        if (isAnswerPhase.value) return `作答階段，剩餘 ${guessTimer.value} 秒`
        if (state.status === 'revealing') return state.guessResult?.correct ? '本輪答對' : '本輪未答對'
        if (state.status === 'finished') return '本局結束'
        return ''
    })

    return {
        isGamePhase, isHintPhase, isAnswerPhase, maxPlayers, isPlayerGuesser, currentGuesserName,
        guessTimer, activeTimer, liveStatusText,
    }
}
