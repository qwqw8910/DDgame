<template>
    <!-- 遊戲畫面：一個全尺寸 <canvas>，依容器大小與 devicePixelRatio 重設解析度 -->
    <div ref="wrap" class="absolute inset-0 touch-none overscroll-none select-none">
        <canvas ref="canvas" class="block size-full" role="img" :aria-label="label" />
    </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { createRenderer } from '../engine/renderer.js'
import { createSingleInput } from '../engine/input.js'

const props = defineProps({
    // 單人模式：整個畫面（與鍵盤）都是翻轉鍵；同機模式由 TapZones 負責輸入
    singleInput: { type: Boolean, default: false },
    label: { type: String, default: '重力跑者遊戲畫面' },
})
const emit = defineEmits(['ready', 'resize', 'flip'])

const wrap = ref(null)
const canvas = ref(null)
let renderer = null
let ro = null
let offInput = null

onMounted(() => {
    renderer = createRenderer(canvas.value)
    const fit = () => {
        const r = wrap.value.getBoundingClientRect()
        renderer.resize(r.width, r.height)
        emit('resize', renderer)
    }
    fit()
    ro = new ResizeObserver(fit)
    ro.observe(wrap.value)
    if (props.singleInput) offInput = createSingleInput(wrap.value, ts => emit('flip', ts))
    emit('ready', renderer)
})

onUnmounted(() => {
    ro?.disconnect()
    offInput?.()
})

defineExpose({ getRenderer: () => renderer, el: wrap })
</script>
