<template>
    <PopoverRoot v-if="voiceSupported">
        <PopoverTrigger :class="btnClass" :aria-label="voiceOn ? '語音主持：開' : '語音主持：關'">
            <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z" />
                <template v-if="voiceOn"><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18 6.5a7.5 7.5 0 0 1 0 11" /></template>
                <path v-else d="m16 9 5 6M21 9l-5 6" />
            </svg>
        </PopoverTrigger>
        <PopoverPortal>
            <PopoverContent :side-offset="8" align="end"
                class="z-50 w-64 rounded-tile bg-raised p-4 text-ink shadow-(--shadow-tile-hover) focus-visible:outline-none">
                <label class="flex items-center justify-between gap-2 text-base">
                    <span>自動念旁白</span>
                    <input v-model="voiceOn" type="checkbox" class="size-5 accent-(--color-brand)" />
                </label>
                <label class="mt-3 block text-base">
                    <span class="mb-1 block text-ink-muted">音量</span>
                    <input v-model.number="voiceVol" type="range" min="0" max="1" step="0.05" class="w-full accent-(--color-brand)" />
                </label>
                <label class="mt-3 block text-base">
                    <span class="mb-1 block text-ink-muted">語速</span>
                    <input v-model.number="voiceRate" type="range" min="0.6" max="1.4" step="0.05" class="w-full accent-(--color-brand)" />
                </label>
                <p class="m-0 mt-3 text-sm leading-relaxed text-ink-muted">手冊的「朗讀」只在你自己的手機播放，建議戴耳機。</p>
            </PopoverContent>
        </PopoverPortal>
    </PopoverRoot>
</template>

<script setup>
import { PopoverRoot, PopoverTrigger, PopoverPortal, PopoverContent } from 'reka-ui'
import { useScriptVoice } from '../composables/useScriptVoice.js'

defineProps({ btnClass: { type: String, default: '' } })
const { voiceSupported, voiceOn, voiceVol, voiceRate } = useScriptVoice()
</script>
