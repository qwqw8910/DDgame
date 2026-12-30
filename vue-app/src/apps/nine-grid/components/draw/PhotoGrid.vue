<!-- 原圖＋分割線，正中央那塊用藍框標出來 -->
<template>
    <div class="relative overflow-hidden bg-white">
        <img :src="src" alt="原圖" draggable="false" class="block size-full object-cover" />
        <PieceShapes :layout="layout" :piece-class="() => 'fill-none stroke-white stroke-2'" class="absolute inset-0 size-full" />
        <PieceShapes :layout="layout" :piece-class="id => (id === 'C' ? 'fill-none stroke-brand stroke-[4]' : 'hidden')" class="absolute inset-0 size-full" />
    </div>
</template>

<script setup>
import PieceShapes from '../PieceShapes.vue'

defineProps({ src: { type: String, required: true }, layout: { type: Object, required: true } })
</script>
