<template>
    <!-- 眼皮轉場：日夜交替時兩片眼皮闔上再睜開，闔眼時顯示一句話（天黑請閉眼 / 天亮了） -->
    <div v-if="active" class="pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-hidden="true">
        <div class="ww-lid-top absolute inset-x-0 top-0 h-[52%] bg-[#05080a] shadow-[0_10px_40px_rgba(0,0,0,0.9)]"></div>
        <div class="ww-lid-bottom absolute inset-x-0 bottom-0 h-[52%] bg-[#05080a] shadow-[0_-10px_40px_rgba(0,0,0,0.9)]"
            @animationend="active = false"></div>
        <p class="ww-lid-text absolute inset-0 m-0 grid place-items-center font-display text-3xl text-[#E8ECF2]">{{ text }}</p>
    </div>
</template>

<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
    playKey: { type: Number, default: 0 }, // 每次遞增就播放一次
    text: { type: String, default: '' },
})
const active = ref(false)

watch(() => props.playKey, async () => {
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return
    active.value = false
    await Promise.resolve()
    active.value = true
})
</script>

<style scoped>
.ww-lid-top { animation: ww-lid-top 1.5s ease-in-out both; }
.ww-lid-bottom { animation: ww-lid-bottom 1.5s ease-in-out both; }
.ww-lid-text { animation: ww-lid-text 1.5s ease-in-out both; }
@keyframes ww-lid-top { 0% { transform: translateY(-100%); } 28%, 52% { transform: translateY(0); } 100% { transform: translateY(-100%); } }
@keyframes ww-lid-bottom { 0% { transform: translateY(100%); } 28%, 52% { transform: translateY(0); } 100% { transform: translateY(100%); } }
@keyframes ww-lid-text { 0%, 24% { opacity: 0; } 36%, 48% { opacity: 1; } 60%, 100% { opacity: 0; } }
</style>
