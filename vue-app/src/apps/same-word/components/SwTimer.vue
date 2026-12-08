<!-- 倒數：ring（書寫用的圓環）或 bar（接句用的橫條）。共用急迫色、role="timer" 與最後 3 秒滴答 -->
<template>
    <div v-if="variant === 'ring'" class="relative grid size-28 place-items-center" role="timer" :aria-label="`剩餘 ${secondsLeft} 秒`">
        <svg viewBox="0 0 100 100" class="absolute inset-0 -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" stroke-width="8" class="text-hairline" />
            <circle cx="50" cy="50" r="44" fill="none" stroke-width="8" stroke-linecap="round"
                :stroke="RING[urgency]" :stroke-dasharray="C" :stroke-dashoffset="C * (1 - ratio)"
                class="transition-[stroke-dashoffset] duration-500 ease-linear motion-reduce:transition-none" />
        </svg>
        <span class="font-display text-3xl tabular-nums" :class="DIGITS[urgency]">{{ secondsLeft }}</span>
    </div>
    <div v-else class="flex items-center gap-3" role="timer" :aria-label="`剩餘 ${secondsLeft} 秒`">
        <div class="h-2.5 flex-1 overflow-hidden rounded-full bg-fill">
            <div class="h-full rounded-full transition-[width] duration-250 ease-linear motion-reduce:transition-none"
                :class="BAR[urgency]" :style="{ width: `${ratio * 100}%` }"></div>
        </div>
        <span class="w-10 text-right font-display text-2xl tabular-nums" :class="DIGITS[urgency]">{{ secondsLeft }}</span>
    </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { timerUrgency } from '../data/constants.js'
import { useSameWordSfx } from '../composables/useSameWordSfx.js'

const props = defineProps({
    endsAt: { type: Number, default: null },     // 截止時間（ms）
    total: { type: Number, required: true },     // 總秒數
    now: { type: Number, required: true },       // 現在時間（ms）
    variant: { type: String, default: 'ring' },  // 'ring' | 'bar'
    tick: { type: Boolean, default: false },     // 最後 3 秒是否響滴答
})

const C = 2 * Math.PI * 44
const seconds = computed(() => Math.max(0, ((props.endsAt ?? 0) - props.now) / 1000))
const secondsLeft = computed(() => Math.ceil(seconds.value))
const ratio = computed(() => Math.min(1, seconds.value / props.total))
const urgency = computed(() => timerUrgency(seconds.value, props.total))

const RING = { normal: 'var(--color-brand)', warn: 'var(--color-warning-ink)', danger: 'var(--color-danger-ink)' }
const BAR = { normal: 'bg-brand', warn: 'bg-warning-ink', danger: 'bg-danger-ink' }
const DIGITS = { normal: 'text-ink', warn: 'text-warning-ink', danger: 'text-danger-ink animate-timer-pulse' }

const { playSfx } = useSameWordSfx()
watch(secondsLeft, (s) => { if (props.tick && s >= 1 && s <= 3) playSfx('tick') })
</script>
