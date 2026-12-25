<template>
    <!-- 換盤、挖餅乾、吃掉一盤、糖霜冰凍 -->
    <div class="grid gap-1.5" :class="side ? 'grid-cols-3' : 'grid-cols-[1fr_1fr_1fr_1.35fr]'">
        <button type="button" :class="btn" :disabled="view.coins < view.rerollCost" @click="emit('reroll')"><b class="block">換三盤</b><span :class="sub">{{ view.rerollCost }} 金</span></button>
        <button type="button" :class="[btn, spooning && '!bg-(--gt-gold)']" :disabled="view.coins < SPOON_COST" :aria-pressed="spooning" @click="emit('spoon')"><b class="block">挖餅乾</b><span :class="sub">{{ SPOON_COST }} 金</span></button>
        <button type="button" :class="btn" :disabled="!view.canPlace" @click="emit('snack')"><b class="block">吃掉一盤</b><span :class="sub">＋{{ SNACK_COIN }} 金</span></button>
        <button type="button" class="gtp-box gtp-press relative overflow-hidden rounded-xl px-0.5 py-1 leading-tight font-bold disabled:cursor-default disabled:text-(--gt-muted)" :disabled="!view.skillReady"
            :class="[side ? 'col-span-3' : '', tall ? 'min-h-[60px] text-lg' : 'min-h-[50px] text-sm', view.skillReady && 'gtp-ready']" @click="emit('skill')">
            <i v-if="!view.skillReady" class="absolute inset-y-0 left-0 bg-[#BFE6F7] transition-[width] duration-200" :style="{ width: `${view.skillPct}%` }" />
            <b class="relative block">糖霜冰凍</b>
            <span class="relative block" :class="tall ? 'text-sm' : 'text-xs'">{{ view.skillFull ? `全場凍住 ${SKILL_FREEZE} 秒` : `再打倒 ${view.skillLeft} 隻` }}</span>
        </button>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import { SPOON_COST, SNACK_COIN, SKILL_FREEZE } from '@gt-plates/index.mjs'

const props = defineProps({
    view: { type: Object, required: true },
    spooning: { type: Boolean, default: false },
    side: { type: Boolean, default: false },
    dense: { type: Boolean, default: false },
})
const emit = defineEmits(['reroll', 'spoon', 'snack', 'skill'])
const tall = computed(() => props.side && !props.dense)
const btn = computed(() => ['gtp-box gtp-press rounded-xl px-0.5 py-1 leading-tight font-bold disabled:cursor-default disabled:border-(--gt-faint) disabled:bg-[#EBD8D0] disabled:text-(--gt-muted)', tall.value ? 'min-h-[58px] text-base' : 'min-h-[50px] text-sm'])
const sub = computed(() => ['block', tall.value ? 'text-sm' : 'text-xs'])
</script>
