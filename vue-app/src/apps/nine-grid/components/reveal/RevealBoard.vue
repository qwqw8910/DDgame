<!-- 拼好的圖：一塊一塊鎖上去 → 可以重播筆跡、疊上原圖。預設 slot 蓋在圖上（投票、得獎標記） -->
<template>
    <div class="ng-reveal min-h-0 flex-1 p-4">
        <div class="ng-reveal-board relative bg-white outline-3 outline-(--ng-bench)">
            <canvas ref="canvas" :width="SIZE" :height="SIZE" class="block size-full" role="img" aria-label="拼好的圖"></canvas>
            <template v-if="mode === 'compare'">
                <img v-if="topic.type === 'photo'" :src="topic.src" alt="原圖" class="absolute inset-0 size-full object-cover" :style="{ opacity: blend / 100 }" />
                <p v-else class="absolute inset-x-0 bottom-0 m-0 bg-(--ng-bench) px-4 py-3 text-center font-display text-[28px] leading-tight text-white">{{ topic.word }}</p>
            </template>
            <slot />
        </div>
    </div>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { drawPiece } from '../../engine/render.js'
import { useReplay } from '../../composables/useReplay.js'

const props = defineProps({
    layout: { type: Object, required: true },
    cells: { type: Object, required: true },
    topic: { type: Object, required: true },
    mode: { type: String, required: true }, // done | replay | compare
    blend: { type: Number, default: 50 },   // 原圖的不透明度
    instant: { type: Boolean, default: false }, // 直接顯示成品，不要一塊一塊鎖
    replayMs: { type: Number, default: undefined },
})
const emit = defineEmits(['lock', 'replaying', 'replayed'])

const SIZE = 1200
const STEP_MS = 220

const canvas = ref(null)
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

const cancel = () => { timers.forEach(clearTimeout); timers = [] }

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
    if (props.instant || props.mode !== 'done' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return putAll()
    timers = props.layout.order.map((id, i) => setTimeout(() => {
        put(id, props.cells[id]?.sheet)
        emit('lock', i)
        if (i === props.layout.order.length - 1) timers = []
    }, 300 + i * STEP_MS))
})
onUnmounted(cancel)
</script>

<style scoped>
.ng-reveal { container-type: size; display: grid; place-items: center; }
.ng-reveal-board { width: min(100cqw, 100cqh); aspect-ratio: 1; }
</style>
