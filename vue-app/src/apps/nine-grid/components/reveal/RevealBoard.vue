<!-- 拼好的圖：中間先放原圖，外圍一塊一塊鎖上去，再把中間翻成補畫的 → 可以重播筆跡、疊上原圖。預設 slot 蓋在圖上（投票、得獎標記） -->
<template>
    <div class="ng-reveal min-h-0 flex-1 p-4">
        <div class="ng-reveal-board relative bg-white outline-3 outline-(--ng-bench)">
            <canvas ref="canvas" :width="SIZE" :height="SIZE" class="block size-full" role="img" aria-label="拼好的圖"></canvas>
            <CenterFlip v-if="covered" :frame="layout.byId.C.frame" :src="topic.src" :sheet="cells.C?.sheet" :flipped="flipped" />
            <img v-if="mode === 'compare' && topic.src" :src="topic.src" alt="原圖" class="absolute inset-0 size-full object-cover" :style="{ opacity: blend / 100 }" />
            <slot />
        </div>
    </div>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import CenterFlip from './CenterFlip.vue'
import { drawPiece } from '../../engine/render.js'
import { useReplay } from '../../composables/useReplay.js'

const props = defineProps({
    layout: { type: Object, required: true },
    cells: { type: Object, required: true },
    topic: { type: Object, required: true },
    mode: { type: String, required: true }, // done | replay | compare
    blend: { type: Number, default: 50 },   // 原圖的不透明度
    instant: { type: Boolean, default: false }, // 直接顯示成品，不要一塊一塊鎖
    elapsed: { type: Number, default: 0 },      // 揭曉已經開始多久（ms）；中途重新整理的人從那裡接著看
    replayMs: { type: Number, default: undefined },
})
const emit = defineEmits(['lock', 'flip', 'replaying', 'replayed'])

const SIZE = 1200
const STEP_MS = 220
const FLIP_AT = 5000 // 先看外圍接得像不像，再翻中間
const FLIP_MS = 700  // 和 CenterFlip 的動畫一樣長

const canvas = ref(null)
const covered = ref(false) // 中間還蓋著牌
const flipped = ref(false)
let timers = []

const put = (id, sheet) => { if (sheet) drawPiece(canvas.value.getContext('2d'), sheet, props.layout.byId[id], SIZE) }
const putAll = () => props.layout.order.forEach(id => put(id, props.cells[id]?.sheet))
function wipe() {
    const ctx = canvas.value.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, SIZE, SIZE)
}

const replay = useReplay({ onFrame: put, onDone: () => emit('replayed'), totalMs: props.replayMs })
watch(replay.current, id => emit('replaying', id))

const cancel = () => { timers.forEach(clearTimeout); timers = []; covered.value = false }

watch(() => props.mode, (mode) => {
    cancel()
    replay.stop()
    if (mode !== 'replay') return putAll()
    wipe()
    replay.play(props.layout, props.cells)
})

// 晚到的補畫上去（中途進來看的人）
watch(() => Object.keys(props.cells).length, () => { if (!timers.length && props.mode !== 'replay') putAll() })

onMounted(() => {
    wipe()
    if (props.mode === 'replay') return replay.play(props.layout, props.cells)
    if (props.instant || props.mode !== 'done' || props.elapsed >= FLIP_AT) return putAll()
    covered.value = true
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const at = (ms, run) => timers.push(setTimeout(run, Math.max(0, ms - props.elapsed)))
    props.layout.order.filter(id => id !== 'C').forEach((id, i) => at(still ? 0 : 300 + i * STEP_MS, () => {
        put(id, props.cells[id]?.sheet)
        emit('lock', i)
    }))
    at(FLIP_AT, () => { flipped.value = true; emit('flip') })
    at(FLIP_AT + FLIP_MS, () => { putAll(); cancel() }) // 晚到的筆跡也在這時補上
})
onUnmounted(cancel)
</script>

<style scoped>
.ng-reveal { container-type: size; display: grid; place-items: center; }
.ng-reveal-board { width: min(100cqw, 100cqh); aspect-ratio: 1; }
</style>
