<template>
    <!-- 階段切換橫幅：短暫浮現、不擋操作；偏上方，避開盤面中央的倒數與公告 -->
    <div v-if="visible" :key="banner.key" class="pointer-events-none fixed inset-x-0 top-[18%] z-[55] flex justify-center" aria-hidden="true">
        <div class="ww-banner flex flex-col items-center gap-1 px-14 py-4 text-white" :style="{ animationDelay: `${banner.delay}ms` }">
            <span class="text-4xl sm:text-5xl">{{ banner.icon }}</span>
            <span class="font-display text-2xl tracking-[0.3em] sm:text-3xl">{{ banner.text }}</span>
        </div>
    </div>
</template>

<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'

const props = defineProps({
    banner: { type: Object, default: null }, // { key, icon, text, delay }；key 變動就重播
})

const visible = ref(false)
let timer = null
watch(() => props.banner?.key, (k) => {
    clearTimeout(timer)
    visible.value = !!k
    if (k) timer = setTimeout(() => { visible.value = false }, props.banner.delay + 1800)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<style scoped>
.ww-banner {
    background: radial-gradient(ellipse at center, rgb(5 8 10 / 0.88) 0%, rgb(5 8 10 / 0.6) 55%, transparent 75%);
    animation: ww-banner 1.8s ease-out both;
}
@keyframes ww-banner {
    0% { opacity: 0; transform: scale(1.15); filter: blur(4px); }
    18% { opacity: 1; transform: scale(1); filter: blur(0); }
    78% { opacity: 1; transform: scale(1); }
    100% { opacity: 0; transform: scale(0.97); }
}
@media (prefers-reduced-motion: reduce) {
    .ww-banner { animation: none; }
}
</style>
