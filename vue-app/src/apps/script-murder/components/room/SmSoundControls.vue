<template>
    <!-- 音效、環境音各自開關＋音量（偏好存在這台瀏覽器）。電腦放在喇叭按鈕的面板，手機放在頂列「更多」選單 -->
    <div class="flex flex-col gap-3">
        <div v-for="ch in channels" :key="ch.key" class="flex flex-col gap-1">
            <div class="flex items-center justify-between gap-2">
                <span class="text-base font-semibold">{{ ch.label }}</span>
                <button type="button" class="h-8 pointer-coarse:h-11 shrink-0 cursor-pointer rounded-full border-0 bg-fill px-3 pointer-coarse:px-4 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    :aria-pressed="ch.on.value" :aria-label="`${ch.label}：${ch.on.value ? '開' : '關'}`" @click="toggle(ch)">
                    {{ ch.on.value ? '開' : '關' }}
                </button>
            </div>
            <p class="m-0 text-sm text-ink-faint">{{ ch.desc }}</p>
            <input type="range" min="0" max="100" step="5" class="w-full accent-[var(--color-brand)]"
                :aria-label="`${ch.label}音量`" :disabled="!ch.on.value" :class="ch.on.value ? '' : 'opacity-40'"
                :value="Math.round(ch.vol.value * 100)" @input="ch.vol.value = $event.target.value / 100" />
        </div>
    </div>
</template>

<script setup>
import { useSmSound } from '../../composables/useSmSound.js'

const { sfxOn, ambientOn, sfxVol, ambientVol, confirmSfx } = useSmSound()

const channels = [
    { key: 'sfx', label: '音效', desc: '翻線索、最後一分鐘時鐘、揭曉真相', on: sfxOn, vol: sfxVol },
    { key: 'ambient', label: '環境音', desc: '故事場景的背景聲（遊戲進行中）', on: ambientOn, vol: ambientVol },
]

function toggle(ch) {
    ch.on.value = !ch.on.value
    if (ch.key === 'sfx' && ch.on.value) confirmSfx()
}
</script>
