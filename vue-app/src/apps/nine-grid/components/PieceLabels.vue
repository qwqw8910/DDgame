<!-- 在每一塊上面放字；預設 slot 參數 { id }。low：九宮格的字靠下，少遮到圖 -->
<template>
    <div class="pointer-events-none absolute inset-0">
        <div v-for="p in layout.pieces" :key="p.id" class="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1 text-center"
            :style="{ left: `${p.label[0] * 100}%`, top: `${(p.label[1] + (low && layout.grid ? LOW : 0)) * 100}%`, width: layout.grid ? '32%' : p.id === 'C' ? '45%' : '25%' }">
            <slot :id="p.id" />
        </div>
    </div>
</template>

<script setup>
defineProps({
    layout: { type: Object, required: true },
    low: { type: Boolean, default: false },
})
const LOW = 0.1
</script>
