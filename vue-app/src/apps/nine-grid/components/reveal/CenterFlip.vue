<!-- 揭曉時蓋在正中央的一張牌：正面是原圖，翻過去是補畫的中間 -->
<template>
    <div class="ng-flip absolute bg-(--ng-bench)" :style="{ left: `${frame.x * 100}%`, top: `${frame.y * 100}%`, width: `${frame.size * 100}%`, height: `${frame.size * 100}%` }">
        <div class="ng-flip-card size-full" :class="flipped && 'ng-flipped'">
            <div role="img" aria-label="原圖的正中央" class="ng-flip-face" :style="photo"></div>
            <canvas ref="back" :width="CELL_PX" :height="CELL_PX" class="ng-flip-face ng-flip-back size-full" aria-hidden="true"></canvas>
        </div>
    </div>
</template>

<script setup>
import { ref, computed, watchEffect } from 'vue'
import { CELL_PX, PAD_PX } from '../../engine/render.js'

const props = defineProps({
    frame: { type: Object, required: true },  // 正中央在整張圖上的範圍
    src: { type: String, default: '' },       // 原圖；還在下載就先是白的
    sheet: { type: Object, default: null },   // 補畫的中間；沒有人補就是空白
    flipped: { type: Boolean, required: true },
})

const photo = computed(() => (props.src ? { background: `url("${props.src}") center / ${100 / props.frame.size}%` } : {}))

const back = ref(null)
watchEffect(() => {
    if (!back.value) return
    const ctx = back.value.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, CELL_PX, CELL_PX)
    if (props.sheet) ctx.drawImage(props.sheet.canvas, PAD_PX, PAD_PX, CELL_PX, CELL_PX, 0, 0, CELL_PX, CELL_PX)
})
</script>

<style scoped>
.ng-flip { perspective: 900px; }
.ng-flip-card { position: relative; transform-style: preserve-3d; transition: transform 700ms cubic-bezier(0.5, 0, 0.2, 1); }
.ng-flipped { transform: rotateY(180deg); }
.ng-flip-face { position: absolute; inset: 0; background-color: #fff; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.ng-flip-back { transform: rotateY(180deg); }
@media (prefers-reduced-motion: reduce) { .ng-flip-card { transition: none; } }
</style>
