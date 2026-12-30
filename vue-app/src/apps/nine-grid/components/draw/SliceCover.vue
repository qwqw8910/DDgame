<!-- 切片：蓋在畫布上，遮住不是自己的部分，並貼上中心那張分給這一片的 1/4（不能改） -->
<template>
    <div class="pointer-events-none absolute inset-0">
        <svg aria-hidden="true" :viewBox="viewBox" class="absolute inset-0 size-full">
            <path :d="`M${x} ${y}h${size}v${size}h${-size}z${path(piece.outline)}${path(piece.clue)}`" fill-rule="evenodd" class="fill-(--ng-bench)" />
            <path :d="path(piece.clue)" fill="#fff" />
        </svg>
        <canvas ref="canvas" :width="CELL_PX" :height="CELL_PX" role="img" aria-label="中心那張分給你的部分" class="absolute inset-0 size-full opacity-70"></canvas>
        <svg aria-hidden="true" :viewBox="viewBox" class="absolute inset-0 size-full">
            <polyline :points="piece.seam.join(' ')" fill="none" stroke="var(--color-brand)" stroke-width="2" stroke-dasharray="6 5" vector-effect="non-scaling-stroke" />
        </svg>
    </div>
</template>

<script setup>
import { ref, computed, watchEffect } from 'vue'
import { CELL_PX, drawPiece } from '../../engine/render.js'

const props = defineProps({
    piece: { type: Object, required: true },
    center: { type: Object, required: true },  // 中心那一塊的版面資料
    clue: { type: Object, default: null },     // 中心畫好的內容 { sheet }；還沒收到就是 null
})

const x = computed(() => props.piece.frame.x)
const y = computed(() => props.piece.frame.y)
const size = computed(() => props.piece.frame.size)
const viewBox = computed(() => `${x.value} ${y.value} ${size.value} ${size.value}`)
const path = points => `M${points.map(p => p.join(' ')).join('L')}z`

const canvas = ref(null)
watchEffect(() => {
    if (!canvas.value) return
    const ctx = canvas.value.getContext('2d')
    const whole = CELL_PX / size.value // 整張圖在這個比例下多大
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, CELL_PX, CELL_PX)
    if (!props.clue) return
    ctx.translate(-x.value * whole, -y.value * whole)
    drawPiece(ctx, props.clue.sheet, props.center, whole, props.piece.clue)
})
</script>
