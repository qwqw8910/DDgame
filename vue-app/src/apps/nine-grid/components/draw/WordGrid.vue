<!-- 文字題目的「整張圖」：題目是整張圖的，藍框才是自己要畫的那一塊（和 PhotoGrid 同一個意思） -->
<template>
    <div class="bg-white text-center">
        <PieceShapes :layout="layout" :piece-class="() => 'fill-none stroke-hairline stroke-2'" class="absolute inset-0 size-full" />
        <PieceShapes :layout="layout" :piece-class="id => (id === 'C' ? 'fill-brand-soft stroke-brand stroke-[4]' : 'hidden')" class="absolute inset-0 size-full" />
        <div class="absolute inset-x-0 top-0 grid place-content-center bg-(--ng-bench) px-2 text-white" :style="{ height: percent(frame.y) }">
            <p class="m-0 text-base leading-tight">整張圖是</p>
            <p class="m-0 font-display text-[clamp(1.125rem,8cqmin,2.75rem)] leading-tight text-balance">{{ word }}</p>
        </div>
        <p class="absolute m-0 grid place-content-center text-[clamp(1rem,6cqmin,1.75rem)] leading-tight font-bold text-brand-ink" :style="{ inset: percent(frame.x) }"><span>只畫<br>這格</span></p>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import PieceShapes from '../PieceShapes.vue'

const props = defineProps({ word: { type: String, required: true }, layout: { type: Object, required: true } })
const frame = computed(() => props.layout.byId.C.frame)
const percent = v => `${v * 100}%`
</script>
