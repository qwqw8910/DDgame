// 玩家卡上的提示字牌：每人每輪的字、符號顏色、間諜遮擋，以及翻牌與高亮
import { ref, computed, watch } from 'vue'
import { SYMBOL_COLORS } from '../data/playerLook.js'

const CONFLICT_COLOR = '#F43F5E'

export function useCsHints({ state, playersWithRoles }) {
    // 間諜遮擋字（只存在於第一輪）：揭曉後換回原字，其餘時間顯示「？」
    function isSpyMaskedAt(round, pid, i) {
        const m = state.spyMask
        return round === 1 && !!m && m.playerId === pid && m.index === i
    }
    function spyTile(pid, i, char) {
        const r = state.spyReveal
        const real = r && r.playerId === pid && r.index === i && state.status === 'revealing' ? r.char : null
        return { char: real ?? char, isSpyMask: true, isSymbol: false }
    }

    // 猜題者看到的是代換後的符號，揭曉時可翻回原字
    function guesserTiles(hints, pid, round) {
        const text = hints.find(h => h.playerId === pid)?.maskedText ?? ''
        const realBySymbol = Object.fromEntries(Object.entries(state.symbolMap ?? {}).map(([ch, s]) => [s, ch]))
        return [...text].map((c, i) => (isSpyMaskedAt(round, pid, i)
            ? spyTile(pid, i, c)
            : { char: c, real: realBySymbol[c], tok: SYMBOL_COLORS[c], isSymbol: !!SYMBOL_COLORS[c] }))
    }
    // 提示者看到原文，撞字的牌加上符號角標
    function providerTiles(hints, pid) {
        const chars = hints.find(h => h.playerId === pid)?.chars ?? []
        return chars.map((c, i) => {
            if (c.isSpyMasked) return spyTile(pid, i, c.char)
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

    // 猜題者揭曉時翻開的提示字牌（key = playerId:round:index）
    const flippedHints = ref([])
    function flipHint(pid, round, i) {
        const key = `${pid}:${round}:${i}`
        if (!flippedHints.value.includes(key)) flippedHints.value.push(key)
    }

    // 推理輔助：點一個符號，高亮所有相同符號的字牌（再點一次取消）
    const highlightSymbol = ref('')
    function pickSymbol(sym) { highlightSymbol.value = highlightSymbol.value === sym ? '' : sym }

    watch(() => state.status, (status) => {
        if (status !== 'revealing') flippedHints.value = []
        if (status === 'round1') highlightSymbol.value = ''
    })

    // 揭曉時公布的撞字：符號 ← 原字，以及用過它的玩家暱稱
    const collisionList = computed(() => (state.collisions ?? []).map(c => ({
        ...c,
        names: c.playerIds.map(id => playersWithRoles.value.find(p => p.id === id)?.nickname).filter(Boolean),
    })))

    return { visibleHintRounds, flippedHints, flipHint, highlightSymbol, pickSymbol, collisionList }
}
