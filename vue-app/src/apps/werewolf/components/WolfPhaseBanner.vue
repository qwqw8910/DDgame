<template>
    <!-- 階段切換橫幅：每個階段開始時的大字說明。不透明深色卡片＋亮邊框，蓋過後面的標籤與文字，才不會和背景字混在一起；不擋操作 -->
    <div v-if="visible" :key="banner.key" class="pointer-events-none fixed inset-x-0 top-[9%] z-[90] flex justify-center px-4" role="status">
        <div class="ww-banner flex w-full max-w-[34rem] flex-col items-center gap-1.5 rounded-3xl border-2 border-amber-300/80 px-6 py-5 text-center text-white sm:px-10 sm:py-6"
            :style="{ animationDelay: `${banner.delay}ms`, animationDuration: `${banner.dur}ms` }">
            <span class="text-5xl leading-none sm:text-6xl">{{ banner.icon }}</span>
            <span class="font-display text-3xl tracking-[0.15em] text-amber-200 sm:text-5xl">{{ banner.text }}</span>
            <span v-if="banner.sub" class="text-lg font-semibold leading-snug text-white sm:text-2xl">{{ banner.sub }}</span>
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
    background: rgb(10 14 24 / 0.96);
    box-shadow: 0 0 0 6px rgb(0 0 0 / 0.35), 0 18px 48px rgb(0 0 0 / 0.7);
    text-shadow: 0 2px 6px rgb(0 0 0 / 0.9);
    animation: ww-banner 3.6s ease-out both;
}
@keyframes ww-banner {
    0% { opacity: 0; transform: scale(1.12) translateY(-10px); }
    8% { opacity: 1; transform: scale(1); }
    85% { opacity: 1; transform: scale(1); }
    100% { opacity: 0; transform: scale(0.97); }
}
@media (prefers-reduced-motion: reduce) {
    .ww-banner { animation: none; }
}
</style>
