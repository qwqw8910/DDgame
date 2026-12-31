<!-- 工具列：手機三排放完、不捲動；橫放移到右側，電腦再把粗細直接攤開 -->
<template>
    <div class="flex flex-col gap-2 bg-raised p-2 lg:gap-4 lg:p-4">
        <div class="flex items-center gap-1 side:flex-wrap side:gap-1.5">
            <div class="ng-seg flex-1 side:basis-full" role="group" aria-label="工具">
                <button v-for="(t, i) in TOOLS.slice(0, 3)" :key="t.id" type="button" :aria-pressed="drawing.tool === t.id" :aria-label="t.name" :title="`${t.name}（${i + 1}）`" :aria-keyshortcuts="i + 1" class="relative min-w-0! px-0!" @click="drawing.setTool(t.id)">
                    <NgIcon :name="t.id" /><span class="hidden lg:inline">{{ t.name }}</span><kbd aria-hidden="true" class="absolute top-0.5 right-1 hidden font-sans text-xs leading-none font-bold lg:inline">{{ i + 1 }}</kbd>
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

        <div class="grid grid-cols-9 gap-1 lg:grid-cols-4 lg:gap-2" role="group" aria-label="顏色">
            <button v-for="c in PALETTE" :key="c.hex" type="button" :aria-pressed="drawing.color === c.hex" :aria-label="c.name" :title="c.name" @click="pick(c.hex)"
                :class="SWATCH" :style="{ backgroundColor: c.hex }"></button>
            <button type="button" :aria-pressed="drawing.tool === 'pick'" aria-label="吸色：點圖上的顏色" title="吸色：點圖上的顏色，或把游標移過去按 4" aria-keyshortcuts="4" @click="drawing.togglePick"
                class="relative flex h-11 min-w-0 cursor-pointer items-center justify-center gap-1 rounded-lg bg-fill p-0 text-base font-bold focus-visible:outline-3 focus-visible:outline-brand aria-pressed:bg-brand aria-pressed:text-on-brand lg:col-span-2">
                <NgIcon name="pick" /><span class="hidden lg:inline">吸色</span><kbd aria-hidden="true" class="absolute top-0.5 right-1 hidden font-sans text-xs leading-none font-bold lg:inline">4</kbd>
            </button>
            <button type="button" :disabled="!drawing.picked" :aria-pressed="!!drawing.picked && drawing.color === drawing.picked" aria-label="吸到的顏色" title="吸到的顏色" @click="pick(drawing.picked)"
                class="lg:col-span-2 disabled:cursor-default disabled:border-2 disabled:border-dashed" :class="SWATCH" :style="{ backgroundColor: drawing.picked || 'transparent' }"></button>
        </div>
    </div>
</template>

<script setup>
import NgIcon from '../NgIcon.vue'
import { PALETTE, TOOLS, WIDTHS } from '../../data/tools.js'

const props = defineProps({ drawing: { type: Object, required: true } })

const SWATCH = 'h-11 cursor-pointer rounded-lg border border-ink/20 p-0 focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand aria-pressed:border-3 aria-pressed:border-white aria-pressed:outline-3 aria-pressed:outline-brand'
const DOTS = [4, 8, 14, 22]
const dot = i => ({ width: `${DOTS[i]}px`, height: `${DOTS[i]}px` })

const nextWidth = () => props.drawing.setWidth((props.drawing.widthIndex + 1) % WIDTHS.length)

// 拿著橡皮擦或吸管時選顏色，就是想回去畫
function pick(hex) {
    props.drawing.color = hex
    if (props.drawing.tool === 'pick') props.drawing.togglePick()
    if (props.drawing.tool === 'eraser') props.drawing.tool = 'pen'
}
</script>
