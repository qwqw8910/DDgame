<!-- 開畫前的 3 秒：倒數蓋在紙上，先看清楚線索 -->
<template>
    <div class="absolute inset-0 grid place-content-center p-2">
        <span class="relative grid place-items-center rounded-full bg-(--ng-bench) font-display leading-none text-white outline-3 outline-white"
            :class="spot ? 'size-12 text-[28px]' : 'size-24 text-[56px]'" :style="spot" aria-live="assertive">{{ seconds }}</span>
    </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
    seconds: { type: Number, required: true },
    piece: { type: Object, required: true },
})
// 外圍：倒數放在要畫的那一塊上，不要蓋住線索
const spot = computed(() => {
    const { clue, label, frame } = props.piece
    return clue && { position: 'absolute', translate: '-50% -50%', left: `${(label[0] - frame.x) / frame.size * 100}%`, top: `${(label[1] - frame.y) / frame.size * 100}%` }
})
</script>
