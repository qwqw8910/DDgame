<template>
    <div role="status"
        class="animate-pop-in shrink-0 overflow-hidden rounded-tile bg-raised p-4 text-center shadow-(--shadow-tile)"
        :class="result.winner === 'good' ? 'border-t-4 border-success' : 'border-t-4 border-ruby'">
        <img v-if="winBanner" :src="winBanner" alt="" draggable="false"
            class="-mx-4 -mt-4 mb-3 block aspect-[3/1] w-[calc(100%+2rem)] max-w-none object-cover" />
        <div v-else class="mb-1 text-5xl leading-none" aria-hidden="true">{{ result.winner === 'good' ? '🌅' : '🌕' }}</div>
        <h2 class="m-0 font-display text-2xl font-normal">{{ TEAM_NAMES[result.winner] }}獲勝</h2>
        <p class="m-0 mt-1 text-base text-ink-muted">{{ REASON_LABELS[result.reason] }}</p>
        <p v-if="isPlayer" class="m-0 mt-2 text-lg font-semibold" :class="iWon ? 'text-success-text' : 'text-ruby'">
            {{ iWon ? '你贏了 +1 勝場' : '這局你輸了' }}
        </p>
        <div class="mt-3 flex flex-wrap justify-center gap-2">
            <button type="button" :class="primaryBtnClass" @click="emit('replay')">真相回放</button>
            <button v-if="isHost" type="button" :class="ghostBtnClass" @click="emit('again')">再來一局</button>
            <SwitchGameButton :class="ghostBtnClass" />
        </div>
        <p v-if="!isHost" class="m-0 mt-2 text-base text-ink-faint">等房主按「再來一局」…</p>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import SwitchGameButton from '@/shared/components/room/SwitchGameButton.vue'
import { TEAM_NAMES, REASON_LABELS } from '../data/constants.js'
import { BG } from '../data/assets.js'
import { ghostBtnClass, primaryBtnClass } from '../data/ui.js'

const props = defineProps({
    result: { type: Object, required: true },
    isPlayer: Boolean,
    iWon: Boolean,
    isHost: Boolean,
})
const emit = defineEmits(['replay', 'again'])

const winBanner = computed(() => {
    const w = props.result.winner
    const b = w === 'good' ? BG.winGood : w === 'wolf' ? BG.winWolf : null
    return b?.img ? b.src : null
})
</script>
