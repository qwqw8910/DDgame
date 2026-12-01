<template>
    <div ref="rootRef" class="relative">
        <button type="button" :class="btnClass" title="聲音設定" aria-label="聲音設定" :aria-expanded="open"
            @click="open = !open">
            <span aria-hidden="true" class="text-xl leading-none" :class="anyOn ? '' : 'opacity-50'">{{ anyOn ? '🔊' : '🔇' }}</span>
        </button>
        <div v-if="open"
            class="absolute right-0 top-full z-50 mt-2 flex w-[240px] flex-col gap-3 rounded-tile bg-raised p-3 text-ink shadow-(--shadow-tile) ring-1 ring-hairline">
            <div v-for="ch in channels" :key="ch.key" class="flex flex-col gap-1">
                <div class="flex items-center justify-between">
                    <span class="text-base font-semibold">{{ ch.icon }} {{ ch.label }}</span>
                    <button type="button" class="h-8 cursor-pointer rounded-full border-0 bg-fill px-3 text-base text-ink"
                        :aria-pressed="ch.on.value" @click="ch.on.value = !ch.on.value">{{ ch.on.value ? '開' : '關' }}</button>
                </div>
                <input type="range" min="0" max="100" step="5" class="w-full accent-[var(--color-brand)]"
                    :aria-label="`${ch.label}音量`" :disabled="!ch.on.value" :class="ch.on.value ? '' : 'opacity-40'"
                    :value="Math.round(ch.vol.value * 100)" @input="ch.vol.value = $event.target.value / 100" />
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useWwSound } from '../composables/useWwSound.js'

defineProps({ btnClass: { type: String, default: '' } })

const { sfxOn, ambientOn, sfxVol, ambientVol } = useWwSound()
const open = ref(false)
const rootRef = ref(null)
const anyOn = computed(() => (sfxOn.value && sfxVol.value > 0) || (ambientOn.value && ambientVol.value > 0))

const channels = [
    { key: 'sfx', icon: '🔔', label: '音效', on: sfxOn, vol: sfxVol },
    { key: 'ambient', icon: '🌙', label: '環境音（風、蟲鳴、鳥鳴）', on: ambientOn, vol: ambientVol },
]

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
