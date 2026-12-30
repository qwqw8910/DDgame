<!-- 隔壁的殘邊：裁出鄰居靠近自己的那一側，接在自己畫布外面 -->
<template>
    <div class="relative overflow-hidden bg-white">
        <canvas v-if="strip.depth" ref="canvas" role="img" aria-label="隔壁的殘邊" class="block size-full opacity-60"></canvas>
        <p v-else class="m-0 grid size-full place-items-center bg-fill text-center text-base leading-tight font-bold text-ink-muted"
            :class="!horizontal && '[writing-mode:vertical-rl]'">隔壁沒畫，自由發揮</p>
        <!-- 交界線疊在上面，不占位置，線條才對得齊 -->
        <span aria-hidden="true" class="absolute border-brand" :class="SEAM[strip.side]"></span>
    </div>
</template>

<script setup>
import { ref, computed, watchEffect } from 'vue'
import { CELL_PX, PAD_PX } from '../../engine/render.js'

const props = defineProps({ strip: { type: Object, required: true } }) // { side, edge, sheet, depth }

const SEAM = {
    top: 'inset-x-0 bottom-0 border-b-2 border-dashed', bottom: 'inset-x-0 top-0 border-t-2 border-dashed',
    left: 'inset-y-0 right-0 border-r-2 border-dashed', right: 'inset-y-0 left-0 border-l-2 border-dashed',
}

const canvas = ref(null)
const horizontal = computed(() => props.strip.edge === 'top' || props.strip.edge === 'bottom')

watchEffect(() => {
    if (!canvas.value) return
    const { edge, sheet, depth } = props.strip
    const thick = Math.round(CELL_PX * depth)
    const width = horizontal.value ? CELL_PX : thick
    const height = horizontal.value ? thick : CELL_PX
    const x = PAD_PX + (edge === 'right' ? CELL_PX - thick : 0)
    const y = PAD_PX + (edge === 'bottom' ? CELL_PX - thick : 0)
    Object.assign(canvas.value, { width, height })
    canvas.value.getContext('2d').drawImage(sheet.canvas, x, y, width, height, 0, 0, width, height)
})
</script>
