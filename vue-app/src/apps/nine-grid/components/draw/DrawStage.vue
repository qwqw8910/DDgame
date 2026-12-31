<!--
    畫圖的地方：自己的畫布在中間，補中間時四周的邊接在外側。
    版面用 fr 比例排（畫布 = 1fr，殘邊 = 寬度比例），所以線條在交界處對得齊。
-->
<template>
    <div class="ng-stage flex min-h-0 flex-1 touch-none flex-col select-none [-webkit-touch-callout:none]"
        @pointerdown="drawing.down" @pointermove="drawing.move" @pointerup="drawing.up" @pointercancel="drawing.up"
        @pointerenter="drawing.hover" @pointerleave="drawing.leave" @contextmenu.prevent>
        <div class="ng-fit min-h-0 min-w-0 flex-1 overflow-hidden p-7">
            <div class="ng-board isolate grid" :style="boardStyle">
                <!-- 深色外框墊在最底下，塗成黃色也看得出紙的範圍 -->
                <span v-for="area in ['paper', ...strips.map(s => s.side)]" :key="area" aria-hidden="true" class="-z-10 -m-[3px] bg-(--ng-bench)" :style="{ gridArea: area }"></span>
                <StripView v-for="s in strips" :key="s.side" :strip="s" :style="{ gridArea: s.side }" />
                <div class="relative [grid-area:paper]">
                    <div class="absolute inset-0 overflow-hidden bg-white">
                        <canvas :ref="drawing.attach" :width="SHEET_PX" :height="SHEET_PX" class="absolute" :style="canvasStyle"
                            role="img" aria-label="你的畫布"></canvas>
                        <slot name="over" />
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import StripView from './StripView.vue'
import { CELL_PX, PAD_PX, SHEET_PX } from '../../engine/render.js'

const props = defineProps({
    drawing: { type: Object, required: true },
    strips: { type: Array, default: () => [] },
})

const EMPTY_STRIP = 0.15 // 隔壁沒畫時，放說明文字的寬度
const percent = v => `${v / CELL_PX * 100}%`
const canvasStyle = { left: percent(-PAD_PX), top: percent(-PAD_PX), width: percent(SHEET_PX), height: percent(SHEET_PX), maxWidth: 'none' }

const boardStyle = computed(() => {
    const size = Object.fromEntries(props.strips.map(s => [s.side, s.depth || EMPTY_STRIP]))
    const { top = 0, right = 0, bottom = 0, left = 0 } = size
    const ratio = (1 + left + right) / (1 + top + bottom)
    return {
        aspectRatio: ratio,
        width: `min(100cqw, 100cqh * ${ratio})`,
        gridTemplateColumns: `minmax(0, ${left}fr) minmax(0, 1fr) minmax(0, ${right}fr)`,
        gridTemplateRows: `minmax(0, ${top}fr) minmax(0, 1fr) minmax(0, ${bottom}fr)`,
    }
})
</script>

<style scoped>
.ng-fit { container-type: size; display: grid; place-items: center; }
.ng-board { grid-template-areas: '. top .' 'left paper right' '. bottom .'; }
</style>
