<!--
    結算頒獎：自動跳出對話框，獎項卡片一張張出現；關掉後可用按鈕重看。
    音效由各遊戲在 @card 播放。沒有獎項時什麼都不渲染。
-->
<template>
    <template v-if="awards.length">
        <button type="button" class="btn-secondary btn-full shrink-0" @click="open">🏆 本局頒獎</button>

        <dialog ref="dialog" aria-labelledby="party-awards-title" @close="clearTimers"
            class="m-auto max-h-[92dvh] w-[min(92vw,24rem)] overflow-y-auto rounded-tile bg-raised p-4 text-ink shadow-(--shadow-tile) backdrop:bg-black/70">
            <h2 id="party-awards-title" class="m-0 mb-3 text-center font-display text-xl font-normal">🏆 {{ title }}</h2>
            <ul class="m-0 flex list-none flex-col gap-2 p-0" aria-live="polite">
                <li v-for="(a, i) in awards" :key="a.id"
                    class="flex items-center gap-3 rounded-tile border border-border p-3"
                    :class="i < shown ? 'animate-pop-in' : 'invisible'">
                    <span class="text-4xl leading-none" aria-hidden="true">{{ a.icon }}</span>
                    <div class="min-w-0">
                        <p class="m-0 text-sm font-semibold text-ink-muted">{{ a.title }}</p>
                        <p class="m-0 text-lg font-bold break-words">{{ a.playerIds.map(nameOf).join('、') }}</p>
                        <p class="m-0 text-sm text-ink-muted">{{ a.desc }}</p>
                    </div>
                </li>
            </ul>
            <button type="button" class="btn-primary btn-full mt-3" @click="dialog.close()">收下獎項</button>
        </dialog>
    </template>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'

const props = defineProps({
    awards: { type: Array, default: () => [] },
    nameOf: { type: Function, required: true },
    title: { type: String, default: '本局頒獎' },
    delay: { type: Number, default: 2000 },  // 自動跳出前的等待，讓勝負音效先播完
    hold: { type: Boolean, default: false }, // 有其他彈窗時先不要跳
})
const emit = defineEmits(['card'])

const FIRST_MS = 300
const STEP_MS = 900

const dialog = ref(null)
const shown = ref(0)
let timers = []
let opened = false

function clearTimers() {
    timers.forEach(clearTimeout)
    timers = []
}

function open() {
    clearTimers()
    if (!dialog.value || dialog.value.open) return
    opened = true
    dialog.value.showModal()
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        shown.value = props.awards.length
        emit('card', 0)
        return
    }
    shown.value = 0
    timers = props.awards.map((_, i) => setTimeout(() => {
        shown.value = i + 1
        emit('card', i)
    }, FIRST_MS + i * STEP_MS))
}

onMounted(() => {
    watch(() => props.hold, (hold) => {
        if (opened || !props.awards.length) return
        clearTimers()
        if (!hold) timers = [setTimeout(open, props.delay)]
    }, { immediate: true })
})
onUnmounted(clearTimers)
</script>
