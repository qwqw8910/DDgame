<!-- 裝飾圖：載入失敗改顯示 fallback emoji（沒給就整個不顯示），不留破圖 -->
<template>
    <img v-if="!broken" :src="badgeUrl(name)" alt="" :width="size" :height="size" class="shrink-0 object-contain"
        :style="{ width: `${size}px`, height: `${size}px` }" @error="broken = true" />
    <span v-else-if="fallback" aria-hidden="true">{{ fallback }}</span>
</template>

<script setup>
import { ref } from 'vue'
import { badgeUrl } from '../data/constants.js'

defineProps({
    name: { type: String, required: true },
    size: { type: Number, default: 24 },
    fallback: { type: String, default: '' },
})
const broken = ref(false)
</script>
