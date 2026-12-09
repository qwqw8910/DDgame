<template>
    <div class="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-tile bg-raised px-3 py-2 shadow-(--shadow-tile)" aria-live="polite">
        <div class="flex min-w-0 items-center gap-2">
            <WwIcon :id="isNight ? 'night' : 'day'" :size="28" />
            <div class="flex min-w-0 flex-col">
                <span class="truncate text-lg font-bold leading-tight">{{ statusLabel }}</span>
                <span class="truncate text-base leading-tight text-ink-muted">{{ statusHint }}</span>
            </div>
        </div>
        <div class="flex items-center gap-3">
            <span class="text-base text-ink-muted">存活 {{ aliveCount }} / {{ view.seats.length }}</span>
            <span v-if="view.endsAt && remaining >= 0" role="timer"
                :class="['font-mono text-2xl font-bold tabular-nums', remaining <= 5 ? 'text-ruby animate-timer-pulse' : 'text-ink']">
                {{ formatSeconds(remaining) }}
            </span>
        </div>
        <p v-if="narration" :key="narration" class="m-0 w-full border-t border-hairline pt-1.5 text-lg font-semibold leading-snug text-heading">🎙️ {{ narration }}</p>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import WwIcon from './WwIcon.vue'
import { formatSeconds } from '../data/constants.js'

const props = defineProps({
    view: { type: Object, required: true },
    isNight: Boolean,
    statusLabel: { type: String, required: true },
    statusHint: { type: String, required: true },
    remaining: { type: Number, required: true },
    narration: { type: String, default: '' },
})

const aliveCount = computed(() => (props.view.seats ?? []).filter(s => s.alive).length)
</script>
