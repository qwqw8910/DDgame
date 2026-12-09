<template>
    <!-- 階段切換橫幅：每個階段開始時的大字說明；不擋操作，偏上方，避開盤面中央的倒數與公告 -->
    <div v-if="visible" :key="banner.key" class="pointer-events-none fixed inset-x-0 top-[14%] z-[55] flex justify-center px-4" role="status">
        <div class="ww-banner flex max-w-[92vw] flex-col items-center gap-2 px-8 py-6 text-center text-white sm:px-16"
            :style="{ animationDelay: `${banner.delay}ms`, animationDuration: `${banner.dur}ms` }">
            <span class="text-6xl sm:text-7xl">{{ banner.icon }}</span>
            <span class="font-display text-4xl tracking-[0.2em] sm:text-6xl">{{ banner.text }}</span>
            <span v-if="banner.sub" class="text-xl font-semibold leading-snug sm:text-3xl">{{ banner.sub }}</span>
        </div>
    </div>
</template>

<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'

const props = defineProps({
    banner: { type: Object, default: null }, // { key, icon, text, sub, delay, dur }；key 變動就重播
})

const visible = ref(false)
let timer = null
watch(() => props.banner?.key, (k) => {
    clearTimeout(timer)
    visible.value = !!k
    if (k) timer = setTimeout(() => { visible.value = false }, props.banner.delay + props.banner.dur)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<style scoped>
.ww-banner {
    background: radial-gradient(ellipse at center, rgb(5 8 10 / 0.92) 0%, rgb(5 8 10 / 0.72) 60%, transparent 80%);
    text-shadow: 0 2px 12px rgb(0 0 0 / 0.8);
    animation: ww-banner 3.6s ease-out both;
}
@keyframes ww-banner {
    0% { opacity: 0; transform: scale(1.15); filter: blur(4px); }
    10% { opacity: 1; transform: scale(1); filter: blur(0); }
    85% { opacity: 1; transform: scale(1); }
    100% { opacity: 0; transform: scale(0.97); }
}
@media (prefers-reduced-motion: reduce) {
    .ww-banner { animation: none; }
}
</style>
