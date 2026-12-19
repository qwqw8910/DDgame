<template>
    <!-- 角色造型小圖示（與 canvas 同一份幾何資料） -->
    <svg viewBox="-1.15 -1.15 2.3 2.3" aria-hidden="true" class="block">
        <path :d="d" :fill="color" />
    </svg>
</template>

<script setup>
import { computed } from 'vue'
import { shapeSvgPath } from '../data/constants.js'

const props = defineProps({
    shape: { type: String, required: true },
    color: { type: String, default: 'currentColor' },
})
const d = computed(() => shapeSvgPath(props.shape))
</script>
