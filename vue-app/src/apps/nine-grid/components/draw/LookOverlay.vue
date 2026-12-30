<!-- 開畫前的 3 秒：蓋在紙上。中心先看「整張圖」與自己要畫哪一塊；其他人看殘邊與別人寫的說明 -->
<template>
    <div class="absolute inset-0 grid p-2" :class="!topic ? 'place-content-center place-items-center gap-3' : photo ? 'place-items-end' : 'items-end justify-items-center'">
        <PhotoGrid v-if="photo" :src="topic.src" :layout="layout" class="absolute! inset-0" />
        <WordGrid v-else-if="topic" :word="topic.word" :layout="layout" class="absolute inset-0" />
        <HintBubble v-else-if="hint" :hint="hint" class="relative" />
        <span class="relative grid place-items-center rounded-full bg-(--ng-bench) font-display leading-none text-white outline-3 outline-white"
            :class="topic || spot ? 'size-12 text-[28px]' : 'size-24 text-[56px]'" :style="spot" aria-live="assertive">{{ seconds }}</span>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import HintBubble from '../HintBubble.vue'
import PhotoGrid from './PhotoGrid.vue'
import WordGrid from './WordGrid.vue'

const props = defineProps({
    layout: { type: Object, required: true },
    topic: { type: Object, default: null }, // 只有畫中心的人有
    hint: { type: Object, default: null },  // { name, text }
    seconds: { type: Number, required: true },
    piece: { type: Object, required: true },
})
const photo = computed(() => props.topic?.type === 'photo')
// 切片：倒數放在要畫的那一側，不要蓋住中心分到的那一塊
const spot = computed(() => {
    const { clue, label, frame } = props.piece
    return clue && { position: 'absolute', translate: '-50% -50%', left: `${(label[0] - frame.x) / frame.size * 100}%`, top: `${(label[1] - frame.y) / frame.size * 100}%` }
})
</script>
