<template>
    <!--
      遊戲中的疊層資訊。
      solo ：左上距離與最高分；右上音效、暫停
      local：只在畫面底部正中（觸控區交界的死區上）放一顆小暫停鍵，賽道上方不放控制元件
    -->
    <div class="pointer-events-none absolute inset-0 select-none">
        <template v-if="mode === 'solo'">
            <div class="absolute top-[max(10px,env(safe-area-inset-top))] left-[max(14px,env(safe-area-inset-left))] font-text text-ink">
                <p class="m-0 font-display text-[32px] leading-none tabular-nums" aria-live="off">{{ distance }}<span class="ml-1 text-base text-ink-muted">m</span></p>
                <p class="m-0 mt-1 text-sm text-ink-muted tabular-nums">最高 {{ best }} m</p>
            </div>
            <div class="pointer-events-auto absolute top-[max(10px,env(safe-area-inset-top))] right-[max(14px,env(safe-area-inset-right))] flex gap-2">
                <button type="button" class="gr-btn-icon bg-raised/80" :aria-pressed="!isSfxMuted" :aria-label="isSfxMuted ? '開啟音效' : '關閉音效'"
                    :title="isSfxMuted ? '開啟音效' : '關閉音效'" @mousedown.prevent @click="toggleSfxMute">
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-5">
                        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
                        <path v-if="isSfxMuted" d="M16 9.5l5 5M21 9.5l-5 5" />
                        <path v-else d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11" />
                    </svg>
                </button>
                <button v-if="showPause" type="button" class="gr-btn-icon bg-raised/80" @mousedown.prevent aria-label="暫停" title="暫停（Esc）" @click="$emit('pause')">
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" class="size-5"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
                </button>
            </div>
        </template>
        <template v-else>
            <button v-if="showPause" type="button" aria-label="暫停" title="暫停（Esc）" @mousedown.prevent @click="$emit('pause')"
                class="pointer-events-auto absolute bottom-[max(6px,env(safe-area-inset-bottom))] left-1/2 grid size-9 -translate-x-1/2 cursor-pointer place-items-center rounded-full border-0 bg-raised/80 text-ink shadow-(--shadow-tile) focus-visible:outline-2 focus-visible:outline-brand">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" class="size-4"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
            </button>
        </template>
        <p v-if="debug" class="absolute bottom-1 left-2 m-0 font-mono text-xs text-ink-faint">{{ debug }}</p>
    </div>
</template>

<script setup>
import { useRunSfx } from '../composables/useRunSfx.js'

defineProps({
    mode: { type: String, default: 'solo' },
    distance: { type: Number, default: 0 },
    best: { type: Number, default: 0 },
    showPause: { type: Boolean, default: true },
    debug: { type: String, default: '' },
})
defineEmits(['pause'])

const { isSfxMuted, toggleSfxMute } = useRunSfx()
</script>
