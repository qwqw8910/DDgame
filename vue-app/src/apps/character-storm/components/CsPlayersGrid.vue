<template>
    <div class="cs-players-grid" :class="{
        'cs-players-grid--dense': count > 6 && !compact, 'cs-players-grid--roomy': count <= 6,
        'cs-players-grid--quad': count <= 4, 'cs-players-grid--compact': compact }" :style="gridStyle">
        <CsPlayerCard v-for="p in players" :key="p.id" :player="p" :players="players" :state="state"
            :my-player-id="myPlayerId" :is-guesser="isPlayerGuesser(p)" :is-hint-phase="isHintPhase"
            :hint-rounds="visibleHintRounds" :flipped="flippedHints" :highlight="highlightSymbol"
            @react="(id, emoji) => emit('react', id, emoji)" @flip="flipHint" @pick-symbol="pickSymbol" />
    </div>
</template>

<script setup>
// 默契字囊團 — 玩家卡片格：依人數決定欄列數，並管理字牌的翻開與符號高亮
import { computed } from 'vue'
import CsPlayerCard from './CsPlayerCard.vue'

const props = defineProps({
    state: { type: Object, required: true },
    players: { type: Array, required: true },
    myPlayerId: { type: String, default: '' },
    isPlayerGuesser: { type: Function, required: true },
    isHintPhase: { type: Boolean, default: false },
    compact: { type: Boolean, default: false },
    hints: { type: Object, required: true },   // useCsHints()
})
const emit = defineEmits(['react'])

const { visibleHintRounds, flippedHints, flipHint, highlightSymbol, pickSymbol } = props.hints

const count = computed(() => props.players.length)
const gridStyle = computed(() => (props.compact
    ? { '--cs-cols': 4, '--cs-rows': Math.ceil(count.value / 4) }
    : { '--cs-rows': Math.ceil(count.value / (count.value <= 4 ? 2 : 3)) }))
</script>
