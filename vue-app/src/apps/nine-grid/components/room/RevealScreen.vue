<!-- 揭曉：成品 → 回放並公布作者 → 對比原圖。照伺服器時間走，大家看到的一樣 -->
<template>
    <div class="ng-review">
        <RevealBoard :layout="layout" :cells="cells" :topic="topic" :mode="mode" :blend="blend" :replay-ms="REPLAY_MS" @lock="i => $emit('lock', i)" @replaying="id => replaying = id" />
        <div class="ng-review-side">
            <!-- 說明、名字與原圖拉桿共用一個位子；沒東西時也留著，圖才不會忽大忽小 -->
            <div v-if="topic.type === 'photo' || hasWords" class="mx-auto mb-3 grid w-[min(100%-2rem,28rem)] flex-none items-end *:[grid-area:1/1]">
                <label v-if="topic.type === 'photo'" class="flex items-center gap-3 rounded-2xl bg-raised px-4 text-base font-bold" :class="mode !== 'compare' && 'invisible'">
                    <span class="flex-none">成品</span>
                    <input v-model.number="blend" type="range" min="0" max="100" aria-label="原圖的透明度" class="h-11 w-full accent-(--color-brand)" />
                    <span class="flex-none">原圖</span>
                </label>
                <HintBubble v-if="hasWords" :hint="words ?? { name: '', text: '' }" :class="!words && 'invisible'" />
            </div>
            <BenchPlate :name="title" :note="note"><slot /></BenchPlate>
        </div>
    </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import BenchPlate from '../BenchPlate.vue'
import HintBubble from '../HintBubble.vue'
import RevealBoard from '../reveal/RevealBoard.vue'
import { REVEAL_MS } from '../../data/constants.js'

const props = defineProps({
    view: { type: Object, required: true },
    layout: { type: Object, required: true },
    cells: { type: Object, required: true },
    topic: { type: Object, required: true },
    msLeft: { type: Number, required: true },
})
defineEmits(['lock'])

const REPLAY_MS = REVEAL_MS.replay - 1500 // 播完停一下再換對比
const mode = computed(() => {
    if (props.msLeft <= REVEAL_MS.compare) return 'compare'
    return props.msLeft <= REVEAL_MS.compare + REVEAL_MS.replay ? 'replay' : 'done'
})
const blend = ref(50)
const replaying = ref('')

// 回放到哪一塊，就顯示畫的人當時看到的說明；看成品時輪流顯示大家取的名字
const hasWords = computed(() => Object.keys(props.view.hints).length + props.view.titles.length > 0)
const words = computed(() => {
    const { hints, titles, names } = props.view
    const bubble = (n, text) => n && { name: names[n.by] ?? '玩家', text }
    if (mode.value === 'replay') return bubble(hints[replaying.value], hints[replaying.value]?.text)
    if (mode.value !== 'done' || !titles.length) return null
    const shown = 1 - (props.msLeft - REVEAL_MS.compare - REVEAL_MS.replay) / REVEAL_MS.full
    const n = titles[Math.min(titles.length - 1, Math.max(0, Math.floor(shown * titles.length)))]
    return bubble(n, `這張叫《${n.text}》`)
})

const title = computed(() => {
    if (mode.value === 'done') return '修好了'
    if (mode.value === 'compare') return props.topic.type === 'photo' ? '原圖長這樣' : '題目'
    return replaying.value ? props.view.names[props.view.authors[replaying.value]] ?? '' : '回放'
})
const note = computed(() => {
    if (mode.value === 'done') return `第 ${props.view.imageIndex + 1} 張，共 ${props.view.imageCount} 張`
    if (mode.value === 'compare') return props.topic.type === 'photo' ? `${props.topic.owner || '玩家'}傳的圖片` : props.topic.word
    return replaying.value ? `畫${props.layout.byId[replaying.value].name}` : ''
})
</script>
