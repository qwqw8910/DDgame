<!-- 整張圖的縮圖：哪幾塊畫好了、現在輪到哪一塊 -->
<template>
    <div role="img" :aria-label="label" class="aspect-square p-0.5">
        <PieceShapes :layout="layout" :piece-class="id => ['stroke-ink stroke-[1.5]', id === current ? 'fill-brand' : done.includes(id) ? 'fill-ink/60' : 'fill-white']" class="block size-full" />
    </div>
</template>

<script setup>
import { computed } from 'vue'
import PieceShapes from './PieceShapes.vue'

const props = defineProps({
    layout: { type: Object, required: true },
    done: { type: Array, default: () => [] },
    current: { type: String, default: '' },
})

const label = computed(() => `畫好 ${props.done.length} 塊，共 ${props.layout.pieces.length} 塊${props.current ? `；現在畫${props.layout.byId[props.current].name}` : ''}`)
</script>
