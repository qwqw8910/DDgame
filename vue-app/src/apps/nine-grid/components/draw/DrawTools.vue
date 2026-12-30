<!-- 工具列：手機三排放完、不捲動；橫放移到右側，電腦再把粗細直接攤開 -->
<template>
    <div class="flex flex-col gap-2 bg-raised p-2 lg:gap-4 lg:p-4">
        <div class="flex items-center gap-1 side:flex-wrap side:gap-1.5">
            <div class="ng-seg flex-1 side:basis-full" role="group" aria-label="工具">
                <button v-for="t in TOOLS" :key="t.id" type="button" :aria-pressed="drawing.tool === t.id" :aria-label="t.name" :title="t.name" class="min-w-0! px-0!" @click="drawing.tool = t.id">
                    <NgIcon :name="t.id" /><span class="hidden lg:inline">{{ t.name }}</span>
                </button>
            </div>
            <button type="button" class="ng-btn-icon side:flex-1 lg:hidden" :disabled="drawing.tool === 'fill'" :aria-label="`粗細：${WIDTHS[drawing.widthIndex].name}，按一下換下一種`" @click="nextWidth">
                <span class="rounded-full bg-ink" :style="dot(drawing.widthIndex)"></span>
            </button>
            <button type="button" class="ng-btn-icon side:flex-1" aria-label="復原" title="復原" :disabled="!drawing.steps.length" @click="drawing.undo"><NgIcon name="undo" /></button>
            <button type="button" class="ng-btn-icon side:flex-1" aria-label="重做" title="重做" :disabled="!drawing.undone.length" @click="drawing.redo"><NgIcon name="redo" /></button>
            <button type="button" class="ng-btn-icon side:flex-1" aria-label="全部清除" title="全部清除" :disabled="!drawing.ops.length" @click="drawing.clear"><NgIcon name="clear" /></button>
        </div>

        <div class="ng-seg hidden lg:flex" role="group" aria-label="粗細">
            <button v-for="(w, i) in WIDTHS" :key="w.w" type="button" :aria-pressed="drawing.widthIndex === i" :aria-label="w.name" :title="w.name" @click="drawing.setWidth(i)">
                <span class="rounded-full bg-current" :style="dot(i)"></span>
            </button>
        </div>

        <div class="grid grid-cols-8 gap-1 lg:grid-cols-4 lg:gap-2" role="group" aria-label="顏色">
            <button v-for="c in PALETTE" :key="c.hex" type="button" :aria-pressed="drawing.color === c.hex" :aria-label="c.name" :title="c.name" @click="pick(c.hex)"
                class="h-11 cursor-pointer rounded-lg border border-ink/20 p-0 focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand aria-pressed:border-3 aria-pressed:border-white aria-pressed:outline-3 aria-pressed:outline-brand"
                :style="{ backgroundColor: c.hex }"></button>
        </div>
    </div>
</template>

<script setup>
import NgIcon from '../NgIcon.vue'
import { PALETTE, WIDTHS } from '../../data/tools.js'

const props = defineProps({ drawing: { type: Object, required: true } })

const TOOLS = [{ id: 'pen', name: '畫筆' }, { id: 'fill', name: '填色' }, { id: 'eraser', name: '橡皮擦' }]
const DOTS = [4, 8, 14, 22]
const dot = i => ({ width: `${DOTS[i]}px`, height: `${DOTS[i]}px` })

const nextWidth = () => props.drawing.setWidth((props.drawing.widthIndex + 1) % WIDTHS.length)

// 拿著橡皮擦時選顏色，就是想回去畫
function pick(hex) {
    props.drawing.color = hex
    if (props.drawing.tool === 'eraser') props.drawing.tool = 'pen'
}
</script>
