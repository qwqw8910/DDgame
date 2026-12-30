<!--
    畫圖的地方：自己的畫布在中間，隔壁的殘邊接在外側，要留線條的方向有燈。
    版面用 fr 比例排（畫布 = 1fr，殘邊 = 寬度比例），所以線條在交界處對得齊。
-->
<template>
    <div class="ng-stage flex min-h-0 flex-1 touch-none flex-col select-none [-webkit-touch-callout:none]"
        @pointerdown="drawing.down" @pointermove="drawing.move" @pointerup="drawing.up" @pointercancel="drawing.up" @contextmenu.prevent>
        <slot />
        <div class="ng-fit min-h-0 min-w-0 flex-1 overflow-hidden p-7">
            <div class="ng-board isolate grid" :style="boardStyle">
                <!-- 深色外框墊在最底下，塗成黃色也看得出紙的範圍 -->
                <span v-for="area in ['paper', ...strips.map(s => s.side)]" :key="area" aria-hidden="true" class="-z-10 -m-[3px] bg-(--ng-bench)" :style="{ gridArea: area }"></span>
                <StripView v-for="s in strips" :key="s.side" :strip="s" :style="{ gridArea: s.side }" />
                <div class="relative [grid-area:paper]">
                    <!-- 畫中心時：四周露出別人的紙，看得出手上這張只是整張圖的一塊 -->
                    <template v-if="guide">
                        <span v-for="at in layout.grid ? AROUND : []" :key="at.left + at.top" aria-hidden="true" class="absolute -z-20 size-full border-2 border-ink/30 bg-white/45" :style="at"></span>
                        <PieceShapes v-if="!layout.grid" :layout="layout" :piece-class="() => 'fill-white/45 stroke-ink/30 stroke-2'" class="absolute -inset-1/2 -z-20 size-[200%]" />
                    </template>
                    <div class="absolute inset-0 overflow-hidden bg-white">
                        <canvas :ref="drawing.attach" :width="SHEET_PX" :height="SHEET_PX" class="absolute" :style="canvasStyle"
                            role="img" aria-label="你的畫布"></canvas>
                        <!-- 虛線只疊在畫面上，不進筆跡，所以只有作畫的人看得到。白底藍線，塗什麼顏色都看得見 -->
                        <svg v-if="guide" class="pointer-events-none absolute inset-0 size-full" fill="none" aria-hidden="true">
                            <rect v-for="line in GUIDE_LINES" :key="line.class" v-bind="{ ...guideBox, ...line }" />
                        </svg>
                        <slot name="over" />
                    </div>
                    <span v-for="side in lampSides" :key="side" role="img" :aria-label="lampLabel(side)"
                        class="pointer-events-none absolute grid size-6 place-items-center rounded-full border-2 transition-colors duration-150"
                        :class="[LAMP[side], lit(side) ? 'border-brand bg-brand text-on-brand' : 'border-ink bg-white']">
                        <NgIcon v-if="lit(side)" name="check" class="size-4!" />
                    </span>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import NgIcon from '../NgIcon.vue'
import PieceShapes from '../PieceShapes.vue'
import StripView from './StripView.vue'
import { isLit } from '../../engine/bleed.js'
import { CELL_PX, PAD_PX, SHEET_PX } from '../../engine/render.js'

const props = defineProps({
    drawing: { type: Object, required: true },
    layout: { type: Object, required: true },
    strips: { type: Array, default: () => [] },
    lampSides: { type: Array, default: () => [] },
    guide: { type: Number, default: 0 }, // 虛線離四邊多遠（占格子邊長的比例），0 = 不畫
})

const EMPTY_STRIP = 0.15 // 隔壁沒畫時，放說明文字的寬度
const SIDE_NAMES = { top: '上邊', right: '右邊', bottom: '下邊', left: '左邊' }
const LAMP = {
    top: '-top-[26px] left-[calc(50%-12px)]', bottom: '-bottom-[26px] left-[calc(50%-12px)]',
    left: 'top-[calc(50%-12px)] -left-[26px]', right: 'top-[calc(50%-12px)] -right-[26px]',
}

const lit = side => isLit(props.drawing.distances[side], props.guide || undefined)
const lampLabel = side => SIDE_NAMES[side] + (lit(side) ? '' : '還沒') + (props.guide ? '超過虛線' : '畫到邊') + (lit(side) ? '了' : '')

const GAP = 10 // 和隔壁的紙隔多遠（px）
const AROUND = [-1, 0, 1].flatMap(y => [-1, 0, 1].filter(x => x || y).map(x => ({ left: `calc(${x * 100}% + ${x * GAP}px)`, top: `calc(${y * 100}% + ${y * GAP}px)` })))

const GUIDE_LINES = [{ class: 'stroke-white', 'stroke-width': 4 }, { class: 'stroke-brand', 'stroke-width': 2, 'stroke-dasharray': '8 6' }]
const guideBox = computed(() => {
    const at = `${props.guide * 100}%`, size = `${(1 - props.guide * 2) * 100}%`
    return { x: at, y: at, width: size, height: size }
})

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
/* 高度不夠時，參考照片改放左邊，把高度留給畫布 */
@media (orientation: landscape), (max-height: 720px) { .ng-stage { flex-direction: row; } }
.ng-fit { container-type: size; display: grid; place-items: center; }
.ng-board { grid-template-areas: '. top .' 'left paper right' '. bottom .'; }
</style>
