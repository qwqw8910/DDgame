<template>
    <div class="game-card cs-phase-card" aria-live="polite">
        <p class="cs-phase-title">{{ phaseLabel(state.status) }}</p>
        <div v-if="total > 0" class="cs-progress-track" role="progressbar" :aria-valuemin="0"
            :aria-valuemax="total" :aria-valuenow="submitted" :aria-label="`提交進度 ${submitted}/${total}`">
            <div class="cs-progress-fill" :style="{ width: `${progressPct}%` }"></div>
        </div>
        <p class="cs-phase-progress">
            <template v-if="total > 0">已提交 {{ submitted }}/{{ total }} · </template>
            <span class="cs-phase-role">{{ phaseHintText(state.status, state.isGuesser) }}</span>
        </p>
    </div>
</template>

<script setup>
// 默契字囊團 — 左上階段卡：階段名稱、提交進度、我該做什麼
// 進度：提示階段＝提示者送出進度；作答階段＝猜題者本地送出進度；其他不顯示
import { computed } from 'vue'
import { phaseLabel, phaseHintText } from '../data/phases.js'

const props = defineProps({
    state: { type: Object, required: true },
    players: { type: Array, required: true },
    isHintPhase: { type: Boolean, default: false },
    isAnswerPhase: { type: Boolean, default: false },
    guessSubmitted: { type: Boolean, default: false },
})

const cluePlayers = computed(() => props.players.filter(p => p.role !== 'guesser'))
const total = computed(() => {
    if (props.isHintPhase) return cluePlayers.value.length
    return props.isAnswerPhase ? 1 : 0
})
const submitted = computed(() => {
    if (props.isHintPhase) {
        const clueIds = new Set(cluePlayers.value.map(p => p.id))
        return props.state.submittedPlayerIds.filter(id => clueIds.has(id)).length
    }
    return props.isAnswerPhase && props.guessSubmitted ? 1 : 0
})
const progressPct = computed(() => (total.value
    ? Math.min(100, Math.round((submitted.value / total.value) * 100))
    : 0))
</script>
