// 底部輸入欄：提示（出牌）與猜題的輸入、檢查、送出
import { ref, computed, watch, nextTick } from 'vue'
import { checkHint, countHan, stripSpaces } from '../data/hintRules.js'
import { useCsDraftShare } from './useCsDraftShare.js'

export function useCsInputs({ game, phase, sfx }) {
    const { state, roomState } = game
    const { isHintPhase, isAnswerPhase, guessTimer } = phase
    const { playSfx, haptic } = sfx

    // ── 提示 ──────────────────────────────────────────────────────
    const hintInput = ref('')
    const hintError = ref('')
    const hintBarRef = ref(null)
    const maxHintChars = computed(() => state.myQuota || 4)
    const hintCharCount = computed(() => countHan(hintInput.value))
    const hintSubmitted = computed(() => isHintPhase.value && state.submittedPlayerIds.includes(roomState.myPlayerId))
    const canSubmitHint = computed(() => hintCharCount.value > 0 && !hintError.value && !hintSubmitted.value)

    const validateHint = () => { hintError.value = checkHint(hintInput.value, maxHintChars.value, state.currentWord?.word) }

    function sendHint() {
        if (!canSubmitHint.value) return
        validateHint() // 送出前再檢查一次（字數上限、題目可能在輸入後才變）
        if (hintError.value) return
        game.submitHint(stripSpaces(hintInput.value))
        playSfx('submit')
        haptic(20)
        hintInput.value = ''
    }

    // ── 猜題 ──────────────────────────────────────────────────────
    const guessInput = ref('')
    const guessSubmitted = ref(false)
    const guessBarRef = ref(null)

    function sendGuess(domValue) {
        if (guessSubmitted.value) return
        // 子元件傳來 input 實際內容，避免輸入法組字期間 v-model 尚未同步
        if (typeof domValue === 'string') guessInput.value = domValue
        game.submitGuess(guessInput.value.trim()) // 允許空白（時間到自動交卷）
        guessSubmitted.value = true
        playSfx('submit')
        haptic(20)
    }

    useCsDraftShare({
        guessInput,
        canShare: () => state.isGuesser && isAnswerPhase.value && !guessSubmitted.value,
        send: game.typeGuess,
    })

    // ── 換階段 ────────────────────────────────────────────────────
    function resetInputs() {
        hintInput.value = ''
        guessInput.value = ''
        guessSubmitted.value = false
    }
    watch(() => state.status, (status) => {
        if (isAnswerPhase.value) {
            guessInput.value = ''
            guessSubmitted.value = false
            nextTick(() => guessBarRef.value?.focus())
        }
        // 進入第二輪時，重置提示輸入狀態讓提示者可以再輸入
        if (status === 'round2') {
            hintInput.value = ''
            hintError.value = ''
        }
        if (isHintPhase.value && !state.isGuesser && !hintSubmitted.value) {
            nextTick(() => hintBarRef.value?.focus())
        }
    })

    // 時間到自動送出（要排在上面的換階段重置之後）
    watch(guessTimer, (val) => {
        if (val === 0 && state.isGuesser && !guessSubmitted.value && isAnswerPhase.value) sendGuess()
    })

    // 打字 / 輸入錯誤的音效
    watch(hintCharCount, (n, old) => { if (n > old) playSfx('type') })
    watch(() => guessInput.value.length, (n, old) => { if (n > old) playSfx('type') })
    watch(hintError, (err, old) => { if (err && !old) playSfx('error') })

    return {
        hintInput, hintError, hintBarRef, maxHintChars, hintSubmitted, canSubmitHint, validateHint, sendHint,
        guessInput, guessSubmitted, guessBarRef, sendGuess, resetInputs,
    }
}
