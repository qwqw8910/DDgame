<template>
    <!-- 短片的時鐘：從上一個鏡頭的時間跳到這個鏡頭的時間；stopped 時冒號不再閃 -->
    <span class="font-text text-4xl font-medium tabular-nums text-white max-sm:text-3xl">
        <template v-if="parts">{{ parts[0] }}<span :class="{ 'sm-film-colon': !stopped }">:</span>{{ parts[1] }}</template>
        <template v-else>{{ to }}</template>
    </span>
</template>

<script setup>
import { computed } from 'vue'
import { LEAD_MS, minutesOf, clockText } from '../../data/film.js'

const props = defineProps({
    from: { type: String, default: '' },
    to: { type: String, required: true },
    elapsed: { type: Number, required: true }, // 這個鏡頭播了幾毫秒
    stopped: { type: Boolean, default: false },
})

const ROLL_MS = LEAD_MS - 300
const parts = computed(() => {
    const end = minutesOf(props.to)
    if (end === null) return null
    const start = minutesOf(props.from) ?? end
    const p = Math.min(1, props.elapsed / ROLL_MS)
    return clockText(Math.round(start + (end - start) * (1 - (1 - p) ** 3))).split(':')
})
</script>

<style scoped>
.sm-film-colon { animation: sm-film-colon 1s steps(1) infinite; }
@keyframes sm-film-colon { 50% { opacity: 0.25; } }
@media (prefers-reduced-motion: reduce) {
    .sm-film-colon { animation: none; }
}
</style>
