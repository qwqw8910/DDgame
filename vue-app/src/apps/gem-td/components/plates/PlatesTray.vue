<template>
    <!-- 三盤挑一盤：拖到桌上，或點一下轉方向 -->
    <div ref="root" class="grid grid-flow-col auto-cols-[minmax(0,1fr)] gap-2" aria-label="這次的甜點盤">
        <button v-for="(p, i) in plates" :key="`${deal}-${i}`" type="button" :style="{ animationDelay: `${i * 60}ms` }" :aria-label="label(p)"
            class="gtp-box gtp-plate gtp-plate--in relative grid grid-rows-[1fr_auto] place-items-center rounded-2xl p-0"
            :class="[heightClass, p.own && 'gtp-plate--own', !ready && '!bg-[#F3E3DC]', heldIndex === i && 'opacity-35']"
            @pointerdown.prevent="emit('plate-down', i, $event)">
            <span v-if="p.own" class="absolute -top-[9px] right-1.5 rounded-[9px] bg-(--gt-gold) px-2 text-xs leading-[19px] font-bold">可合成</span>
            <PlatesShape :plate="p" :box="box" />
            <small class="w-full pt-0.5 pb-[5px] text-center leading-tight font-bold tracking-[-.02em] whitespace-nowrap" :class="side && !dense ? 'text-sm' : 'text-[13px]'">{{ KINDS[p.kind].name }}・{{ KINDS[p.kind].role }}</small>
        </button>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { KINDS } from '@gt-plates/index.mjs'
import PlatesShape from './PlatesShape.vue'

const props = defineProps({
    plates: { type: Array, required: true },
    deal: { type: Number, required: true }, // 發盤次數：變了就重播進場動畫
    ready: { type: Boolean, default: true }, // 現在能不能放
    heldIndex: { type: Number, default: -1 },
    side: { type: Boolean, default: false },
    dense: { type: Boolean, default: false }, // 矮螢幕
})
const emit = defineEmits(['plate-down'])
const root = ref(null)
defineExpose({ plateEl: i => root.value?.children[i] })

const heightClass = computed(() => (props.dense ? 'h-[90px]' : props.side ? 'h-[172px]' : 'h-28'))
const box = computed(() => (props.dense ? { w: 90, h: 48, max: 30 } : props.side ? { w: 122, h: 108, max: 38 } : { w: 96, h: 68, max: 30 }))
const label = p => `${KINDS[p.kind].name} ${p.level} 級，${KINDS[p.kind].role}，附 ${p.cells.length - 1} 塊餅乾${p.own ? '，可合成' : ''}`
</script>
