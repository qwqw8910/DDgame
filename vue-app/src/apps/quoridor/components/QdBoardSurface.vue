<template>
    <!-- 木頭棋盤底：側面厚度、外框、格子與溝槽、各自的目標邊。只是畫面，不接任何操作。 -->
    <g aria-hidden="true">
        <defs>
            <clipPath :id="clipId"><rect x="2" y="2" :width="BOARD_SIZE - 4" :height="BOARD_SIZE - 4" rx="20" /></clipPath>
        </defs>
        <rect x="2" :y="2 + BOARD_DEPTH" :width="BOARD_SIZE - 4" :height="BOARD_SIZE - 4" rx="20" class="fill-(--qd-side) stroke-(--qd-line)" stroke-width="4" />

        <!-- 木紋圖整張鋪滿，格子直接露出木紋；外框與溝槽疊在上面 -->
        <g :clip-path="`url(#${clipId})`">
            <rect :width="BOARD_SIZE" :height="BOARD_SIZE" class="fill-(--qd-wood)" />
            <image :href="WOOD_URL" :width="BOARD_SIZE" :height="BOARD_SIZE" preserveAspectRatio="none" />
        </g>
        <path :d="FRAME_PATH" fill-rule="evenodd" class="fill-(--qd-frame)/80" />
        <path :d="GROOVE_PATH" fill-rule="evenodd" class="fill-(--qd-groove) stroke-(--qd-line)" stroke-width="2.5" />
        <rect x="2" y="2" :width="BOARD_SIZE - 4" :height="BOARD_SIZE - 4" rx="20" fill="none" class="stroke-(--qd-line)" stroke-width="4" />

        <rect v-for="g in goalBars" :key="g.seat" v-bind="g.rect" rx="3" :class="g.cls" class="stroke-(--qd-line)" stroke-width="2.5" paint-order="stroke" />
    </g>
</template>

<script setup>
import { computed, useId } from 'vue'
import { N, CELL, PAD, BOARD_SIZE, BOARD_DEPTH, SEAT_STYLES, WOOD_URL, cellPos, goalBar } from '../data/constants.js'

const props = defineProps({
    goals: { type: Array, required: true },
    active: { type: Array, default: () => [] },
})

const clipId = useId()

// 圓角矩形的路徑；外圈與格子放在同一條 path、用 evenodd 挖洞，81 格只要畫一個元素
const roundRect = (x, y, size, r) => `M${x + r} ${y}h${size - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${size - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - size}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - size}a${r} ${r} 0 0 1 ${r} ${-r}z`

const RIM = 5 // 溝槽區比格子範圍多出的邊
const INNER = roundRect(PAD - RIM, PAD - RIM, BOARD_SIZE - (PAD - RIM) * 2, 12)
const FRAME_PATH = roundRect(2, 2, BOARD_SIZE - 4, 20) + INNER
const GROOVE_PATH = INNER + Array.from({ length: N * N }, (_, i) => {
    const { x, y } = cellPos(Math.floor(i / N), i % N)
    return roundRect(x, y, CELL, 8)
}).join('')

const goalBars = computed(() => props.goals
    .map((side, seat) => ({ seat, rect: goalBar(side), cls: (SEAT_STYLES[seat] ?? SEAT_STYLES[0]).fill }))
    .filter(g => props.active[g.seat] !== false))
</script>
