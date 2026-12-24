// 本局回顧（前端自行記錄，結算畫面顯示）
import { ref, computed, watch } from 'vue'

export function useCsTurnHistory({ state, playersWithRoles }, { isPlayerGuesser, currentGuesserName }) {
    const turnHistory = ref([])
    const correctTurnCount = computed(() => turnHistory.value.filter(t => t.correct).length)

    watch(() => state.status, (next, prev) => {
        if (next === 'round1' && (prev === 'finished' || prev === 'waiting')) turnHistory.value = []
        if (next !== 'revealing' || !state.currentWord?.word) return
        const guesser = playersWithRoles.value.find(isPlayerGuesser)
        turnHistory.value.push({
            id: Date.now(),
            guesserId: guesser?.id ?? '',
            guesser: guesser?.nickname ?? currentGuesserName.value,
            word: state.currentWord.word,
            correct: !!state.guessResult?.correct,
            round: state.round1GuessResult?.correct ? 1 : 2,
        })
    })

    return { turnHistory, correctTurnCount }
}
