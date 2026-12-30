<!-- 這張圖的得獎格子 -->
<template>
    <div class="ng-review">
        <RevealBoard :layout="layout" :cells="cells" :topic="topic" mode="done" instant>
            <PieceShapes v-if="any" :layout="layout" :piece-class="id => (badges[id] ? 'fill-none' : 'fill-white/70')" class="absolute inset-0 size-full" />
            <PieceShapes :layout="layout" :piece-class="id => (badges[id] ? 'fill-none stroke-brand stroke-[5]' : 'hidden')" class="absolute inset-0 size-full" />
            <PieceLabels v-slot="{ id }" :layout="layout">
                <template v-if="badges[id]">
                    <p v-for="a in badges[id]" :key="a.id" class="m-0 flex items-center whitespace-nowrap gap-1 rounded-full bg-brand px-1.5 py-0.5 text-base font-bold text-on-brand"><NgIcon :name="a.id" class="size-5! max-lg:hidden" />{{ a.title }}</p>
                    <p class="m-0 max-w-full truncate rounded-lg bg-white px-2 text-base font-bold">{{ view.names[view.authors[id]] }}</p>
                </template>
            </PieceLabels>
        </RevealBoard>
        <div class="ng-review-side">
            <BenchPlate :name="any ? '這張圖的得獎人' : '這張圖沒有人得獎'" :note="last ? '接著是總頒獎' : '準備修下一張'"><slot /></BenchPlate>
        </div>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import BenchPlate from '../BenchPlate.vue'
import NgIcon from '../NgIcon.vue'
import PieceLabels from '../PieceLabels.vue'
import PieceShapes from '../PieceShapes.vue'
import RevealBoard from '../reveal/RevealBoard.vue'
import { AWARDS } from '../../data/constants.js'

const props = defineProps({
    view: { type: Object, required: true },
    layout: { type: Object, required: true },
    cells: { type: Object, required: true },
    topic: { type: Object, required: true },
})

// 格子 → 得到的獎項
const badges = computed(() => {
    const out = {}
    for (const a of AWARDS) for (const id of props.view.winners?.[a.id] ?? []) (out[id] ??= []).push(a)
    return out
})
const any = computed(() => Object.keys(badges.value).length > 0)
const last = computed(() => props.view.imageIndex + 1 >= props.view.imageCount)
</script>
