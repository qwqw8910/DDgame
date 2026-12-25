<template>
    <!-- 已拿到的食譜卡：點一下看說明 -->
    <div class="flex items-center gap-1.5" :class="[side && !dense ? 'min-h-[52px] flex-wrap' : 'touch-pan-x overflow-x-auto [scrollbar-width:none]', dense ? 'min-h-[38px]' : 'min-h-[44px]']" aria-label="已拿到的食譜卡">
        <p v-if="!cards.length" class="m-0 text-sm font-bold text-white">打倒蟲子就能拿到食譜卡</p>
        <button v-for="[id, n] in cards" :key="id" type="button" class="gtp-box gtp-press relative flex-none rounded-[10px] p-[3px]" :class="dense ? 'size-[34px]' : side ? 'size-[52px]' : 'size-10'"
            :aria-label="`${CARDS[id].name}：${CARDS[id].text}`" @click="emit('show', `${CARDS[id].name}：${CARDS[id].text}`)">
            <img :src="plateImage(CARDS[id].img)" alt="" class="pointer-events-none size-full object-contain" />
            <b v-if="n > 1" class="absolute -right-[5px] -bottom-[3px] min-w-[18px] rounded-[9px] bg-(--gt-accent) px-[3px] text-center text-xs leading-[18px] text-white">{{ n }}</b>
        </button>
    </div>
</template>

<script setup>
import { CARDS } from '@gt-plates/index.mjs'
import { plateImage } from '../../data/plates.js'

defineProps({
    cards: { type: Array, required: true }, // [食譜卡 id, 張數]
    side: { type: Boolean, default: false },
    dense: { type: Boolean, default: false },
})
const emit = defineEmits(['show'])
</script>
