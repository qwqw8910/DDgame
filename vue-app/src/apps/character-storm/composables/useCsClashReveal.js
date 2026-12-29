// 揭曉時的撞字演出：一組一組高亮、翻開原字，同時讓畫面喊出是誰撞到誰
import { computed, ref, watch, onUnmounted } from 'vue'

const START_MS = 600     // 題目字牌翻開後才開始
const TOTAL_MS = 6000    // 全部演完的目標時間；組數多就加快
const MIN_STEP_MS = 900
const MAX_STEP_MS = 1800

/**
 * @param {object} state       遊戲狀態
 * @param {object} clashList   computed：[{ char, symbol, names }]
 */
export function useCsClashReveal(state, clashList) {
    const index = ref(-1)    // 目前演到第幾組；等於組數代表演完
    let timer = null

    const currentClash = computed(() => clashList.value[index.value] ?? null)
    const revealedSymbols = computed(() => new Set(clashList.value.slice(0, index.value + 1).map(c => c.symbol)))

    function advance(stepMs) {
        index.value += 1
        if (index.value < clashList.value.length) timer = setTimeout(advance, stepMs, stepMs)
    }

    watch(() => state.status, (status) => {
        clearTimeout(timer)
        index.value = -1
        const count = clashList.value.length
        if (status !== 'revealing' || !count) return
        const stepMs = Math.min(MAX_STEP_MS, Math.max(MIN_STEP_MS, TOTAL_MS / count))
        timer = setTimeout(advance, START_MS, stepMs)
    }, { immediate: true })
    onUnmounted(() => clearTimeout(timer))

    return { currentClash, revealedSymbols }
}
