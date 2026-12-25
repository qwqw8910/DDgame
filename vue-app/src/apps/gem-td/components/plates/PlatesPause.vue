<template>
    <PlatesDialog title="暫停" closable @close="emit('resume')">
        <button type="button" data-main class="gtp-box gtp-press gtp-main mt-2.5 block min-h-[60px] w-full rounded-[14px] !bg-(--gt-accent) text-[21px] font-bold !text-white" @click="emit('resume')">繼續</button>
        <button type="button" class="gtp-box gtp-press mt-2.5 block min-h-[54px] w-full rounded-[14px] text-lg font-bold" :aria-pressed="!muted" @click="emit('mute')">音效：{{ muted ? '關' : '開' }}</button>
        <button type="button" class="gtp-box gtp-press mt-2.5 block min-h-[54px] w-full rounded-[14px] text-lg font-bold" @click="emit('quit')">放棄這局</button>
        <dl v-if="keyboard" class="mt-4 mb-0 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-left text-base">
            <template v-for="[keys, what] in KEYS" :key="what"><dt><kbd class="gt-kbd">{{ keys }}</kbd></dt><dd class="m-0 text-base">{{ what }}</dd></template>
        </dl>
    </PlatesDialog>
</template>

<script setup>
import { useMediaQuery } from '@/shared/composables/useMediaQuery.js'
import PlatesDialog from './PlatesDialog.vue'

const KEYS = [['1～4', '拿起盤子，點桌面放下'], ['R', '轉方向（右鍵也可以）'], ['Q', '糖霜冰凍'], ['D', '換三盤'], ['F', '切換速度']]
defineProps({ muted: { type: Boolean, required: true } })
const emit = defineEmits(['resume', 'mute', 'quit'])
const keyboard = useMediaQuery('(hover: hover) and (pointer: fine)')
</script>
