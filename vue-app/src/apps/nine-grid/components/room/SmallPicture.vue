<!-- 一張成品的縮圖。共用一張離屏畫布，一塊一塊慢慢畫，才不會卡住畫面或吃光手機記憶體 -->
<template>
    <canvas ref="canvas" :width="SIZE" :height="SIZE" class="block aspect-square w-full rounded-xl bg-white outline-1 outline-hairline" role="img" :aria-label="`第 ${image + 1} 張成品`"></canvas>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { createSheet, renderOps, drawPiece, maskOf } from '../../engine/render.js'

const props = defineProps({
    image: { type: Number, required: true },
    pictures: { type: Object, required: true },
    ready: { type: Boolean, required: true },
})

const SIZE = 600
const canvas = ref(null)
let gone = false

async function paint() {
    const ctx = canvas.value.getContext('2d')
    for (const piece of props.pictures.layoutOf(props.image).pieces) {
        await new Promise(r => setTimeout(r, 16))
        if (gone) return
        shared.sheet ??= createSheet()
        drawPiece(ctx, renderOps(props.pictures.opsOf(props.image, piece.id), shared.sheet, maskOf(piece)), piece, SIZE)
    }
}
onMounted(() => watch(() => props.ready, (yes) => { if (yes) paint() }, { immediate: true }))
onUnmounted(() => { gone = true })
</script>

<script>
const shared = { sheet: null }
</script>
