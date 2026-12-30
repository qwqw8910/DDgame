<!-- 整張圖的分割線：每一塊一個多邊形，顏色與線條由 pieceClass(id) 給 Tailwind class -->
<template>
    <svg aria-hidden="true" viewBox="0 0 100 100" class="pointer-events-none overflow-visible" stroke-linejoin="round">
        <polygon v-for="p in layout.pieces" :key="p.id" :points="p.outline.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')" :class="pieceClass(p.id)" vector-effect="non-scaling-stroke" />
    </svg>
</template>

<script setup>
defineProps({
    layout: { type: Object, required: true },
    pieceClass: { type: Function, required: true },
})
</script>
