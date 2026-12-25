<template>
    <!-- 倒數：操作列、頂列和會蓋住操作列的面板（搜證卡片、我的推理）都用這個。
         剩不到 30 秒變成實心色塊，不只靠文字變紅；負的外距讓色塊不推擠旁邊的字 -->
    <p v-if="left !== null" role="timer" :aria-label="`剩餘 ${clockText(left)}`"
        :class="['m-0 shrink-0 font-text font-medium tabular-nums', size, left <= HURRY_SEC ? '-mx-1 rounded-full bg-brand px-1.5 text-on-brand' : 'text-ink']">{{ clockText(left) }}</p>
</template>

<script setup>
import { computed, inject } from 'vue'
import { SM_NOW } from '../../data/constants.js'
import { HURRY_SEC, clockText, secondsLeft } from '../../data/view.js'

const props = defineProps({
    endsAt: { type: Number, default: null }, // view.endsAt；這個步驟不倒數時是 null
    size: { type: String, default: 'text-lg' }, // 字級 class
})
const now = inject(SM_NOW)
const left = computed(() => secondsLeft(props.endsAt, now.value))
</script>
