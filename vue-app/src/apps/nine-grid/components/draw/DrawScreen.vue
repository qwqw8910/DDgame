<!-- 作畫畫面：頂列、畫布與殘邊（或切片的遮罩）、工作台、工具。單機試畫與多人共用 -->
<template>
    <div class="ng-draw min-h-0 flex-1">
        <DrawHeader class="bg-raised [grid-area:header]" :layout="layout" :done="done" :current="cellId" :timed="timed && !looking" :status="status"
            :seconds-left="secondsLeft" :left="left" :leave-label="leaveLabel" @leave="$emit('leave')" />
        <DrawStage class="min-w-0 [grid-area:stage]" :drawing="drawing" :layout="layout" :strips="strips" :lamp-sides="layout.lampSidesOf(cellId)" :guide="cell.stage === 0 ? stripBase : 0">
            <PhotoGuide v-if="topic?.type === 'photo'" :src="topic.src" :layout="layout" />
            <template #over>
                <SliceCover v-if="cell.clue" :piece="cell" :center="layout.byId.C" :clue="clue" />
                <LookOverlay v-if="looking" :layout="layout" :piece="cell" :topic="topic" :hint="hint" :seconds="secondsLeft" />
            </template>
        </DrawStage>
        <BenchPlate class="[grid-area:bench]" :name="cell.stage === 0 ? '只畫正中央' : cell.clue ? '只畫這一片' : cell.name" :note="note">
            <button type="button" class="ng-btn-bench" :disabled="looking" @click="$emit('submit')">畫好了！</button>
        </BenchPlate>
        <DrawTools class="[grid-area:tools]" :drawing="drawing" />
    </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted } from 'vue'
import BenchPlate from '../BenchPlate.vue'
import DrawHeader from './DrawHeader.vue'
import DrawStage from './DrawStage.vue'
import DrawTools from './DrawTools.vue'
import LookOverlay from './LookOverlay.vue'
import PhotoGuide from './PhotoGuide.vue'
import SliceCover from './SliceCover.vue'

const props = defineProps({
    drawing: { type: Object, required: true },
    layout: { type: Object, required: true },       // 整張圖怎麼切（data/layouts.js）
    cellId: { type: String, required: true },
    strips: { type: Array, required: true },
    stripBase: { type: Number, required: true },    // 隔壁最少看得到多寬；中心格照這個畫虛線
    done: { type: Array, required: true },          // 這張圖畫好的格子
    topic: { type: Object, default: null },         // 只有畫中心的人有
    hint: { type: Object, default: null },          // 別人寫的說明 { name, text }
    clue: { type: Object, default: null },          // 切片看得到的中心
    looking: { type: Boolean, required: true },     // 開畫前的 3 秒
    timed: { type: Boolean, default: true },
    secondsLeft: { type: Number, required: true },
    left: { type: Number, required: true },         // 剩餘比例 0～1
    leaveLabel: { type: String, default: undefined },
})
defineEmits(['submit', 'leave'])

const cell = computed(() => props.layout.byId[props.cellId])
const status = computed(() => {
    if (props.looking) return '先看清楚'
    if (props.topic?.word) return `整張圖：${props.topic.word}` // 只寫題目的話，會以為要自己畫完整張
    if (props.hint) return `${props.hint.name}說：${props.hint.text}`
    return props.timed ? '' : '不限時間'
})

const HINTS = ['畫超過虛線', '接住中間的線', '接住兩邊的線', '接著中間往外畫']
const note = computed(() => {
    if (props.drawing.full) return '墨水用完了，先復原一步'
    if (props.drawing.inkUsed >= 0.8) return `墨水剩 ${Math.round((1 - props.drawing.inkUsed) * 100)}%`
    if (cell.value.clue && props.clue && !props.clue.ops.length) return '中間沒畫，自由發揮'
    return HINTS[cell.value.stage]
})

// ── 鍵盤：Ctrl+Z 復原、Ctrl+Y 或 Ctrl+Shift+Z 重做 ──
function onKey(e) {
    if (props.looking || !(e.ctrlKey || e.metaKey)) return
    const key = e.key.toLowerCase()
    if (key !== 'z' && key !== 'y') return
    e.preventDefault()
    key === 'y' || e.shiftKey ? props.drawing.redo() : props.drawing.undo()
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>
