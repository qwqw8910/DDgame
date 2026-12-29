// 玩家卡上的提示字牌：每人每輪的字、符號顏色、高亮，以及揭曉時的撞字演出
import { ref, computed, watch } from 'vue'
import { SYMBOL_COLORS } from '../data/playerLook.js'
import { useCsClashReveal } from './useCsClashReveal.js'

const CONFLICT_COLOR = '#F43F5E'

export function useCsHints({ state, playersWithRoles }) {
    // 猜題者看到的是代換後的符號；原字要等揭曉（collisions）才拿得到，屆時翻回
    function guesserTiles(hints, pid, round) {
        const text = hints.find(h => h.playerId === pid)?.maskedText ?? ''
        const realBySymbol = Object.fromEntries((state.collisions ?? []).map(c => [c.symbol, c.char]))
        return [...text].map(c => ({ char: c, real: realBySymbol[c], tok: SYMBOL_COLORS[c], isSymbol: !!SYMBOL_COLORS[c] }))
    }
    // 提示者看到原文，撞字的牌加上符號角標
    function providerTiles(hints, pid) {
        const chars = hints.find(h => h.playerId === pid)?.chars ?? []
        return chars.map((c) => {
            const symbol = c.isConflict ? state.symbolMap?.[c.char] : undefined
            const tok = c.isConflict ? (SYMBOL_COLORS[symbol] ?? CONFLICT_COLOR) : undefined
            return { char: c.char, tok, symbol, isConflict: c.isConflict, isSymbol: false }
        })
    }
    const tilesOf = round => pid => (state.isGuesser
        ? guesserTiles(state[`round${round}Hints`], pid, round)
        : providerTiles(state[`round${round}HintsProvider`], pid))

    const visibleHintRounds = computed(() => {
        const rounds = [{ round: 1, hintStatus: 'round1', get: tilesOf(1) }]
        if (['round2', 'round2-result', 'revealing'].includes(state.status)) {
            rounds.push({ round: 2, hintStatus: 'round2', get: tilesOf(2) })
        }
        return rounds
    })

    // 推理輔助：點一個符號，高亮所有相同符號的字牌（再點一次取消）
    const highlightSymbol = ref('')
    function pickSymbol(sym) { highlightSymbol.value = highlightSymbol.value === sym ? '' : sym }

    // 揭曉時公布的撞字：符號 ← 原字，以及用過它的玩家暱稱
    const collisionList = computed(() => (state.collisions ?? []).map(c => ({
        ...c,
        names: c.playerIds.map(id => playersWithRoles.value.find(p => p.id === id)?.nickname).filter(Boolean),
    })))

    const { currentClash, revealedSymbols } = useCsClashReveal(state, collisionList)
    // 演出中高亮目前這一組，其餘時間照玩家自己點的
    const activeSymbol = computed(() => currentClash.value?.symbol || highlightSymbol.value)

    watch(() => state.status, (status) => {
        if (status === 'round1' || status === 'revealing') highlightSymbol.value = ''
    })

    return { visibleHintRounds, highlightSymbol: activeSymbol, pickSymbol, currentClash, revealedSymbols }
}
