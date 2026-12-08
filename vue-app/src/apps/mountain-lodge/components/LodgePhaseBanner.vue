<template>
    <!-- 階段切換橫幅：畫面中央短暫浮現（不擋操作），playKey 變動時重播 -->
    <div v-if="visible" :key="playKey" class="pointer-events-none fixed inset-x-0 top-[38%] z-[55] flex justify-center" aria-hidden="true">
        <div class="lodge-banner flex flex-col items-center gap-1 px-10 py-4">
            <span class="text-4xl sm:text-5xl">{{ icon }}</span>
            <span class="neon-heading text-2xl sm:text-3xl font-bold tracking-[0.3em] text-white">{{ text }}</span>
            <span v-if="sub" class="text-sm text-white/80">{{ sub }}</span>
        </div>
    </div>
</template>

<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'

const props = defineProps({
    playKey: { type: Number, default: 0 },
    icon:    { type: String, default: '' },
    text:    { type: String, default: '' },
    sub:     { type: String, default: '' },
})

const visible = ref(false)
let timer = null
watch(() => props.playKey, (k) => {
    if (!k) return
    visible.value = true
    clearTimeout(timer)
    timer = setTimeout(() => { visible.value = false }, 1800)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>
