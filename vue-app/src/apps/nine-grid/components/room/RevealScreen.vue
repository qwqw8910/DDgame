<!-- 揭曉：成品（中間先放原圖，再翻成補畫的）→ 回放並公布作者 → 對比原圖。照伺服器時間走，大家看到的一樣 -->
<template>
    <div class="ng-review">
        <RevealBoard :layout="layout" :cells="cells" :topic="topic" :mode="mode" :blend="blend" :replay-ms="REPLAY_MS" :elapsed="elapsed"
            @lock="i => $emit('lock', i)" @flip="flip" @replaying="id => replaying = id" />
        <div class="ng-review-side">
            <!-- 還沒輪到對比時也留著位子，圖才不會忽大忽小 -->
            <label class="mx-auto mb-3 flex w-[min(100%-2rem,28rem)] flex-none items-center gap-3 rounded-2xl bg-raised px-4 text-base font-bold" :class="mode !== 'compare' && 'invisible'">
                <span class="flex-none">成品</span>
                <input v-model.number="blend" type="range" min="0" max="100" aria-label="原圖的透明度" class="h-11 w-full accent-(--color-brand)" />
                <span class="flex-none">原圖</span>
            </label>
            <BenchPlate :name="title" :note="note"><slot /></BenchPlate>
        </div>
    </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import BenchPlate from '../BenchPlate.vue'
import RevealBoard from '../reveal/RevealBoard.vue'
import { REVEAL_MS } from '../../data/constants.js'

const props = defineProps({
    view: { type: Object, required: true },
    layout: { type: Object, required: true },
    cells: { type: Object, required: true },
    topic: { type: Object, required: true },
    msLeft: { type: Number, required: true },
})
const emit = defineEmits(['lock', 'flip'])

const REPLAY_MS = REVEAL_MS.replay - 1500 // 播完停一下再換對比
const mode = computed(() => {
    if (props.msLeft <= REVEAL_MS.compare) return 'compare'
    return props.msLeft <= REVEAL_MS.compare + REVEAL_MS.replay ? 'replay' : 'done'
})
const elapsed = REVEAL_MS.full + REVEAL_MS.replay + REVEAL_MS.compare - props.msLeft // 進來時已經播了多久
const flipped = ref(elapsed >= REVEAL_MS.full / 2)
function flip() {
    flipped.value = true
    emit('flip')
}
const blend = ref(50)
const replaying = ref('')

const title = computed(() => {
    if (mode.value === 'done') return flipped.value ? '修好了' : '中間先放原圖'
    if (mode.value === 'compare') return '原圖長這樣'
    return replaying.value ? props.view.names[props.view.authors[replaying.value]] ?? '' : '回放'
})
const note = computed(() => {
    if (mode.value === 'done') return `第 ${props.view.imageNo} 張，共 ${props.view.imageCount} 張`
    if (mode.value === 'compare') return props.topic.credit
    return replaying.value ? `畫${props.layout.byId[replaying.value].name}` : ''
})
</script>
