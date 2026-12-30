<!-- 裁成正方形：拖曳移動、拉桿縮放。藍框是第一棒要畫的正中央 -->
<template>
    <NgDialog :open="true" :title="total > 1 ? `裁切圖片 ${step} / ${total}` : '裁切圖片'" note="拖曳圖片，把最好認的部分放進藍框" @update:open="$emit('skip')">
        <div class="mx-auto w-[min(100%,52dvh)]">
            <p v-if="broken" role="alert" class="m-0 py-10 text-center text-base font-bold text-danger-ink">這張圖片打不開，請換 JPG 或 PNG。</p>
            <div v-else ref="stage" tabindex="0" role="group" aria-label="圖片裁切範圍，用方向鍵移動" class="relative aspect-square cursor-grab touch-none overflow-hidden rounded-xl bg-(--ng-bench) select-none active:cursor-grabbing focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
                @pointerdown="down" @pointermove="move" @pointerup="drag = null" @pointercancel="drag = null" @keydown="nudge">
                <img :src="url" alt="" draggable="false" class="pointer-events-none absolute max-w-none" :style="imageStyle" @load="loaded" @error="broken = true" />
                <svg aria-hidden="true" viewBox="0 0 90 90" class="pointer-events-none absolute inset-0 size-full">
                    <path d="M30 0v90M60 0v90M0 30h90M0 60h90" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke" />
                    <rect x="30" y="30" width="30" height="30" fill="none" stroke="var(--color-brand)" stroke-width="4" vector-effect="non-scaling-stroke" />
                </svg>
            </div>
            <label v-if="!broken" class="mt-3 flex items-center gap-3 text-base font-bold">
                <span class="flex-none">放大</span>
                <input :value="zoom" type="range" min="1" max="4" step="0.05" class="h-11 w-full accent-(--color-brand)" @input="setZoom(+$event.target.value)" />
            </label>
        </div>
        <template #footer>
            <button type="button" class="ng-btn flex-1" @click="$emit('skip')">{{ total > 1 ? '跳過這張' : '取消' }}</button>
            <button type="button" class="ng-btn-primary flex-1" :disabled="!size.width || broken" @click="$emit('done', crop)">上傳</button>
        </template>
    </NgDialog>
</template>

<script setup>
import { ref, reactive, computed, onUnmounted } from 'vue'
import NgDialog from '../NgDialog.vue'

const props = defineProps({
    file: { type: File, required: true },
    step: { type: Number, default: 1 },
    total: { type: Number, default: 1 },
})
defineEmits(['done', 'skip'])

const url = URL.createObjectURL(props.file)
onUnmounted(() => URL.revokeObjectURL(url))

const stage = ref(null)
const broken = ref(false)
const zoom = ref(1)
const size = reactive({ width: 0, height: 0 }) // 原圖
const at = reactive({ x: 0, y: 0 })            // 裁切範圍的左上角（原圖像素）
const drag = ref(null)

const side = computed(() => Math.min(size.width, size.height) / zoom.value)
const crop = computed(() => ({ x: Math.round(at.x), y: Math.round(at.y), width: Math.floor(side.value), height: Math.floor(side.value) }))
const imageStyle = computed(() => (size.width ? {
    width: `${size.width / side.value * 100}%`, height: `${size.height / side.value * 100}%`,
    left: `${-at.x / side.value * 100}%`, top: `${-at.y / side.value * 100}%`,
} : { visibility: 'hidden' }))

function moveTo(x, y) {
    at.x = Math.min(size.width - side.value, Math.max(0, x))
    at.y = Math.min(size.height - side.value, Math.max(0, y))
}
function loaded(e) {
    size.width = e.target.naturalWidth
    size.height = e.target.naturalHeight
    moveTo((size.width - side.value) / 2, (size.height - side.value) / 2)
}
// 以畫面中心縮放
function setZoom(value) {
    const cx = at.x + side.value / 2, cy = at.y + side.value / 2
    zoom.value = value
    moveTo(cx - side.value / 2, cy - side.value / 2)
}

function down(e) {
    if (!e.isPrimary) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.value = { px: e.clientX, py: e.clientY, x: at.x, y: at.y }
}
function move(e) {
    if (!drag.value || !e.isPrimary) return
    const scale = side.value / stage.value.clientWidth
    moveTo(drag.value.x - (e.clientX - drag.value.px) * scale, drag.value.y - (e.clientY - drag.value.py) * scale)
}
const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
function nudge(e) {
    const by = KEYS[e.key]
    if (!by) return
    e.preventDefault()
    moveTo(at.x + by[0] * side.value * 0.05, at.y + by[1] * side.value * 0.05)
}
</script>
