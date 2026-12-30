<!-- 作畫畫面：頂列、畫布與殘邊（或切片的遮罩）、工作台、工具。單機試畫與多人共用 -->
<template>
    <div class="ng-draw min-h-0 flex-1">
        <DrawHeader class="bg-raised [grid-area:header]" :layout="layout" :done="done" :current="cellId" :timed="timed && !looking" :status="status"
            :seconds-left="secondsLeft" :left="left" :leave-label="leaveLabel" @leave="$emit('leave')" />
        <DrawStage class="min-w-0 [grid-area:stage]" :drawing="drawing" :strips="strips">
            <template #over>
                <SliceCover v-if="cell.clue" :piece="cell" :center="layout.byId.C" :clue="clue" />
                <LookOverlay v-if="looking" :piece="cell" :seconds="secondsLeft" />
            </template>
        </DrawStage>
        <BenchPlate class="[grid-area:bench]" :name="`只畫${cell.name}`" :note="note">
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
import SliceCover from './SliceCover.vue'
import { TOOLS } from '../../data/tools.js'

const props = defineProps({
    drawing: { type: Object, required: true },
    layout: { type: Object, required: true },       // 整張圖怎麼切（data/layouts.js）
    cellId: { type: String, required: true },
    strips: { type: Array, required: true },
    done: { type: Array, required: true },          // 這張圖畫好的格子
    clue: { type: Object, default: null },          // 畫外圍的人看得到的原圖
    progress: { type: String, default: '' },        // 第幾輪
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
    return props.timed ? props.progress : '不限時間'
})

const note = computed(() => {
    if (props.drawing.tool === 'pick') return '點圖上的顏色'
    if (props.drawing.full) return '墨水用完了，先復原一步'
    if (props.drawing.inkUsed >= 0.8) return `墨水剩 ${Math.round((1 - props.drawing.inkUsed) * 100)}%`
    return cell.value.clue ? '照著原圖往外畫' : '接住四周的線'
})

// ── 鍵盤：1～4 換工具、Ctrl+Z 復原、Ctrl+Y 或 Ctrl+Shift+Z 重做 ──
function onKey(e) {
    if (props.looking) return
    if (!(e.ctrlKey || e.metaKey)) {
        // 看按鍵位置而不是字元：開著注音輸入法時，數字鍵打出來的不是數字
        const picked = TOOLS[/^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1] - 1]
        if (picked && !e.altKey && !e.shiftKey && !e.repeat && !e.target.closest?.('input, textarea')) props.drawing.setTool(picked.id)
        return
    }
    const key = e.key.toLowerCase()
    if (key !== 'z' && key !== 'y') return
    e.preventDefault()
    key === 'y' || e.shiftKey ? props.drawing.redo() : props.drawing.undo()
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>
