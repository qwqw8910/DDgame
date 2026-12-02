<template>
    <!-- 單一玩家卡：色點（含暱稱首字，與棋盤棋子一致）＋名稱＋剩餘擋板；輪到的人有一圈外框 -->
    <div class="flex min-w-0 items-center gap-3 rounded-tile bg-raised p-4 shadow-(--shadow-tile) transition-[box-shadow] duration-150 ease-soft motion-reduce:transition-none max-sm:gap-2 max-sm:p-3"
        :class="[active ? style.ring : '', out ? 'opacity-50' : '']"
        :aria-current="active ? 'true' : undefined">
        <span aria-hidden="true"
            class="grid size-7 shrink-0 place-items-center rounded-full text-base font-medium leading-none text-canvas"
            :class="style.bg">{{ initial }}</span>
        <div class="min-w-0 flex-1">
            <p class="m-0 flex min-w-0 items-center gap-1.5 text-base leading-snug text-ink">
                <span class="truncate">{{ name || '等待加入…' }}</span>
                <span v-if="isMe" class="shrink-0 text-brand-ink">你</span>
            </p>
            <p class="m-0 text-base leading-snug text-ink-faint">
                <template v-if="out">已退場</template>
                <template v-else-if="!online">離線</template>
                <template v-else-if="outcome">{{ outcome }}</template>
                <template v-else>{{ active ? '下棋中' : `目標${goalText}` }}</template>
                <template v-if="showDist && dist >= 0 && !out"> · 最短 {{ dist }} 步</template>
            </p>
        </div>
        <p class="m-0 text-right leading-none text-ink">
            <span class="block font-display text-4xl tabular-nums max-sm:text-3xl">{{ wallsLeft }}</span>
            <span class="mt-1 block text-base text-ink-faint">擋板</span>
        </p>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import { SEAT_STYLES, GOAL_TEXT } from '../data/constants.js'

const props = defineProps({
    seat: { type: Number, required: true },
    name: { type: String, default: '' },
    initial: { type: String, default: '' },
    wallsLeft: { type: Number, default: 0 },
    goal: { type: String, default: 'top' },
    dist: { type: Number, default: -1 },
    showDist: { type: Boolean, default: false },
    active: { type: Boolean, default: false },
    isMe: { type: Boolean, default: false },
    online: { type: Boolean, default: true },
    // 4 人局投降／離開後棋子退場
    out: { type: Boolean, default: false },
    // 結算後顯示的結果文字（獲勝／落敗）；空字串 = 對局中
    outcome: { type: String, default: '' },
})

const style = computed(() => SEAT_STYLES[props.seat] ?? SEAT_STYLES[0])
const goalText = computed(() => GOAL_TEXT[props.goal] ?? '')
</script>
