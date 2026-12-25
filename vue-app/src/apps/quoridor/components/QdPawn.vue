<template>
    <!-- 棋子：角色圖（四個座位輪廓不同）＋肚子上的暱稱首字；剛走過的棋子腳下有一格光暈 -->
    <g class="qd-pawn" :style="{ transform: `translate(${x}px, ${y}px)` }" aria-hidden="true">
        <template v-if="last">
            <rect x="1" y="1" :width="CELL - 2" :height="CELL - 2" rx="8" class="fill-(--qd-light) stroke-(--qd-line)" stroke-width="8" />
            <rect x="1" y="1" :width="CELL - 2" :height="CELL - 2" rx="8" fill="none" :class="style.stroke" stroke-width="4.5" />
        </template>
        <ellipse :cx="CELL / 2" cy="56" rx="24" ry="5" class="fill-(--qd-line)/35" />
        <image :href="pawnUrl(seat)" x="2.1" y="-21" width="55.8" height="81.8" />
        <text :x="CELL / 2" y="42.5" text-anchor="middle" dominant-baseline="central" font-size="23"
            class="fill-white stroke-(--qd-line) font-display" stroke-width="4" stroke-linejoin="round" paint-order="stroke">{{ initial }}</text>
    </g>
</template>

<script setup>
import { computed } from 'vue'
import { CELL, SEAT_STYLES, pawnUrl } from '../data/constants.js'

const props = defineProps({
    seat: { type: Number, required: true },
    // 所在格子的左上角（棋盤座標）
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    initial: { type: String, default: '' },
    // 最後一步就是這枚棋子走的
    last: { type: Boolean, default: false },
})
const style = computed(() => SEAT_STYLES[props.seat] ?? SEAT_STYLES[0])
</script>

<style scoped>
.qd-pawn { transition: transform 180ms var(--ease-soft); }
@media (prefers-reduced-motion: reduce) {
    .qd-pawn { transition: none; }
}
</style>
