<template>
    <!-- 頂列的聲音設定：音效、環境音各自開關＋音量（偏好存在這台瀏覽器） -->
    <div ref="rootRef" class="relative">
        <button type="button" :class="btnClass" title="聲音設定" aria-label="聲音設定" :aria-expanded="open"
            @click="open = !open">
            <RoomIcon :name="anyOn ? 'volume' : 'mute'" />
        </button>
        <div v-if="open"
            class="absolute right-0 top-full z-50 mt-2 flex w-[260px] flex-col gap-3 rounded-tile bg-raised p-3 text-ink shadow-(--shadow-tile) ring-1 ring-hairline">
            <div v-for="ch in channels" :key="ch.key" class="flex flex-col gap-1">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-base font-semibold">{{ ch.label }}</span>
                    <button type="button" class="h-8 shrink-0 cursor-pointer rounded-full border-0 bg-fill px-3 text-base text-ink"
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
    </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import { useSmSound } from '../../composables/useSmSound.js'

defineProps({ btnClass: { type: String, default: '' } })

const { sfxOn, ambientOn, sfxVol, ambientVol, confirmSfx } = useSmSound()
const open = ref(false)
const rootRef = ref(null)
const anyOn = computed(() => (sfxOn.value && sfxVol.value > 0) || (ambientOn.value && ambientVol.value > 0))

const channels = [
    { key: 'sfx', label: '音效', desc: '翻線索、最後一分鐘時鐘、揭曉真相', on: sfxOn, vol: sfxVol },
    { key: 'ambient', label: '環境音', desc: '故事場景的背景聲（遊戲進行中）', on: ambientOn, vol: ambientVol },
]

function toggle(ch) {
    ch.on.value = !ch.on.value
    if (ch.key === 'sfx' && ch.on.value) confirmSfx()
}

function onOutside(e) {
    if (open.value && rootRef.value && !rootRef.value.contains(e.target)) open.value = false
}
function onKey(e) { if (e.key === 'Escape') open.value = false }
onMounted(() => {
    document.addEventListener('pointerdown', onOutside)
    document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', onOutside)
    document.removeEventListener('keydown', onKey)
})
</script>
