<template>
    <!-- 頂列的喇叭按鈕，點開是聲音設定（手機沒有這顆，設定在 SmHeaderMenu 裡） -->
    <div ref="rootRef" class="relative">
        <button type="button" :class="btnClass" title="聲音設定" aria-label="聲音設定" :aria-expanded="open"
            @click="open = !open">
            <RoomIcon :name="anyOn ? 'volume' : 'mute'" />
        </button>
        <div v-if="open"
            class="absolute right-0 top-full z-50 mt-2 w-[260px] rounded-tile bg-raised p-3 text-ink shadow-(--shadow-tile) ring-1 ring-hairline">
            <SmSoundControls />
        </div>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useDismiss } from '@/shared/composables/useDismiss.js'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import SmSoundControls from './SmSoundControls.vue'
import { useSmSound } from '../../composables/useSmSound.js'

defineProps({ btnClass: { type: String, default: '' } })

const { sfxOn, ambientOn, sfxVol, ambientVol } = useSmSound()
const open = ref(false)
const rootRef = ref(null)
useDismiss(open, rootRef)
const anyOn = computed(() => (sfxOn.value && sfxVol.value > 0) || (ambientOn.value && ambientVol.value > 0))
</script>
