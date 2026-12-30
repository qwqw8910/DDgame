<!-- 頂列：離開、整張圖的進度、剩餘時間；下緣是時間條 -->
<template>
    <header class="relative flex h-14 flex-none items-center gap-2 px-3 sm:gap-3 side:gap-2">
        <button type="button" class="ng-btn-icon" :aria-label="leaveLabel" :title="leaveLabel" @click="$emit('leave')"><NgIcon name="close" /></button>
        <MiniBoard :layout="layout" :done="done" :current="current" class="w-9 flex-none" />
        <p class="m-0 min-w-0 flex-1 line-clamp-2 text-base leading-tight font-bold text-balance">{{ status }}</p>
        <p v-if="timed" class="m-0 flex-none font-display text-[32px] leading-none tabular-nums" :class="urgent && 'text-(--ng-alarm)'">{{ secondsLeft }}<span class="ml-1 text-base">秒</span></p>
        <div v-if="timed" aria-hidden="true" class="absolute inset-x-0 bottom-0 h-1.5 bg-hairline">
            <div class="h-full origin-left" :class="urgent ? 'bg-(--ng-alarm)' : 'bg-brand'" :style="{ transform: `scaleX(${left})` }"></div>
        </div>
    </header>
</template>

<script setup>
import { computed } from 'vue'
import MiniBoard from '../MiniBoard.vue'
import NgIcon from '../NgIcon.vue'

const props = defineProps({
    layout: { type: Object, required: true },
    done: { type: Array, required: true },
    current: { type: String, default: '' },
    status: { type: String, default: '' },
    timed: { type: Boolean, default: false },
    secondsLeft: { type: Number, default: 0 },
    left: { type: Number, default: 1 }, // 剩餘比例 0～1
    leaveLabel: { type: String, default: '離開' },
})
defineEmits(['leave'])
const urgent = computed(() => props.secondsLeft <= 5)
</script>
