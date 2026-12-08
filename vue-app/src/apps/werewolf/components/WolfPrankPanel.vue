<template>
    <div
        class="flex shrink-0 flex-col gap-2 rounded-tile bg-raised p-3 shadow-(--shadow-tile)"
        :class="targetSpeaking ? 'ring-2 ring-brand' : ''">
        <p class="m-0 text-base font-semibold"><WwIcon kind="role" id="prankster" :size="22" /> {{ seatLabel(prank.targetId) }} 要說：「{{ prank.text }}」</p>
        <p class="m-0 text-base text-ink-muted">
            {{ hint }}
            已表態：滿意 {{ prank.happy }} 次、不滿意 {{ prank.unhappy }} 次。
        </p>
        <div class="flex gap-2">
            <button type="button" :class="[primaryBtnClass, 'flex-1']" :disabled="!canVerdict" @click="emit('verdict', 'happy')">😊 滿意</button>
            <button type="button" :class="[ghostBtnClass, 'flex-1']" :disabled="!canVerdict" @click="emit('verdict', 'unhappy')">😈 不滿意</button>
        </div>
    </div>
</template>

<script setup>
import WwIcon from './WwIcon.vue'
import { ghostBtnClass, primaryBtnClass } from '../data/ui.js'

defineProps({
    prank: { type: Object, required: true },
    targetSpeaking: Boolean,
    canVerdict: Boolean,
    hint: { type: String, required: true },
    seatLabel: { type: Function, required: true },
})
const emit = defineEmits(['verdict'])
</script>
