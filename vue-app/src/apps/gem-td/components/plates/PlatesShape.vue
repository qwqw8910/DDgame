<template>
    <!-- 一盤的形狀：一座甜點＋幾塊餅乾 -->
    <div class="grid gap-0.5" :style="{ gridTemplate: `repeat(${size.h}, ${unit}px) / repeat(${size.w}, ${unit}px)` }">
        <template v-for="([x, y], n) in plate.cells" :key="n">
            <i v-if="n" class="gtp-cookie" :style="area(x, y)" />
            <div v-else class="relative" :style="area(x, y)">
                <img :src="towerImage(plate.kind)" alt="" class="pointer-events-none absolute -inset-[12%] size-[124%] max-w-none object-contain" draggable="false" />
                <b v-if="plate.level > 1" class="absolute -top-2 -right-1.5 z-1 rounded-lg bg-(--gt-ink) px-[5px] text-[11px] leading-4 whitespace-nowrap text-white">{{ plate.level }} 級</b>
            </div>
        </template>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import { towerImage } from '../../data/gems.js'

const props = defineProps({
    plate: { type: Object, required: true }, // { kind, level, cells }
    box: { type: Object, default: null }, // { w, h, max }：縮到放得進這個大小
    cell: { type: Number, default: 0 }, // 或直接指定一格幾 px
})
const size = computed(() => {
    const xs = props.plate.cells.map(c => c[0]), ys = props.plate.cells.map(c => c[1]), x0 = Math.min(...xs), y0 = Math.min(...ys)
    return { x0, y0, w: Math.max(...xs) - x0 + 1, h: Math.max(...ys) - y0 + 1 }
})
const unit = computed(() => props.cell || Math.min(props.box.max, Math.floor(props.box.w / size.value.w) - 2, Math.floor(props.box.h / size.value.h) - 2))
const area = (x, y) => ({ gridArea: `${y - size.value.y0 + 1} / ${x - size.value.x0 + 1}` })
</script>
