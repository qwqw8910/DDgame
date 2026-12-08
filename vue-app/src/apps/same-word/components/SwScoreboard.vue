<template>
    <ol class="m-0 flex list-none flex-wrap justify-center gap-2 p-0" aria-label="目前分數">
        <li v-for="id in sorted" :key="id"
            class="flex items-center gap-1.5 rounded-full px-3 py-1 text-base"
            :class="id === myId ? 'bg-brand-soft text-ink' : 'bg-fill text-ink-muted'">
            <span v-if="topScore > 0 && (scores[id] ?? 0) === topScore" aria-label="領先">👑</span>
            <span class="max-w-24 truncate">{{ names[id] ?? '?' }}</span>
            <b class="tabular-nums text-ink">{{ scores[id] ?? 0 }}</b>
            <b v-if="deltas?.[id] > 0" class="tabular-nums text-success-text">+{{ deltas[id] }}</b>
        </li>
    </ol>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
    ids: { type: Array, required: true },
    scores: { type: Object, required: true },
    names: { type: Object, required: true },
    deltas: { type: Object, default: null },   // 本輪加分
    myId: { type: String, default: '' },
})

const sorted = computed(() => [...props.ids].sort((a, b) => (props.scores[b] ?? 0) - (props.scores[a] ?? 0)))
// 並列最高分（且大於 0）的人都戴冠
const topScore = computed(() => Math.max(0, ...props.ids.map(id => props.scores[id] ?? 0)))
</script>
