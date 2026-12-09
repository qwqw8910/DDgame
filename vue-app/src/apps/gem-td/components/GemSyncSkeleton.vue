<template>
    <!-- 進房後、收到第一包狀態或型錄之前的骨架畫面：不讓玩家看到一整頁空白 -->
    <main class="mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-3 p-3" aria-busy="true">
        <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
            <div class="flex flex-col gap-3 max-md:hidden">
                <div class="gt-skel h-28" /><div class="gt-skel h-40" />
            </div>
            <div class="relative">
                <div class="gt-skel aspect-square max-h-full w-full" />
                <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center" role="status">
                    <span class="spinner" aria-hidden="true" />
                    <p class="m-0 font-semibold text-(--gt-ink)">同步遊戲畫面中…</p>
                    <template v-if="stuck">
                        <p class="gt-note m-0">好像卡住了，可以再試一次。</p>
                        <div class="flex gap-2">
                            <button class="gt-btn gt-btn--lamp" @click="$emit('sync')">重新同步</button>
                            <button class="gt-btn" @click="$emit('leave')">回到入口</button>
                        </div>
                    </template>
                </div>
            </div>
        </div>
        <div class="gt-skel h-12" />
    </main>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'

const emit = defineEmits(['sync', 'leave'])
// 3 秒還沒等到：自動向伺服器要一次；8 秒仍沒等到：顯示手動重試與離開
const stuck = ref(false)
let autoTimer = null
let stuckTimer = null
onMounted(() => {
    autoTimer = setTimeout(() => emit('sync'), 3000)
    stuckTimer = setTimeout(() => { stuck.value = true }, 8000)
})
onUnmounted(() => { clearTimeout(autoTimer); clearTimeout(stuckTimer) })
</script>

<style scoped>
.gt-skel { border-radius: var(--gt-radius-md); background: var(--gt-track); animation: gt-skel-pulse 1.4s ease-in-out infinite; }
@keyframes gt-skel-pulse { 50% { opacity: 0.55; } }
@media (prefers-reduced-motion: reduce) { .gt-skel { animation: none; } }
</style>
