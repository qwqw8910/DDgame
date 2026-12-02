<template>
    <!--
      單一玩家卡：色點（含暱稱首字，與棋盤棋子一致）＋名稱＋方位／目標＋剩餘擋板；輪到的人有一圈外框。
      用 grid 排版：色點與名稱同一列，副標（4 人局的「下方 → 上緣」）在手機上移到第二列、不被擠到斷行。
    -->
    <div class="qd-card grid min-w-0 items-center gap-x-3 rounded-tile bg-raised p-4 shadow-(--shadow-tile) transition-[box-shadow] duration-150 ease-soft motion-reduce:transition-none max-sm:gap-x-2 max-sm:p-3"
        :class="[active ? style.ring : '', out ? 'opacity-50 grayscale' : '', position ? 'qd-card--four' : '']"
        :aria-current="active ? 'true' : undefined">
        <span aria-hidden="true"
            class="qd-dot grid size-7 shrink-0 place-items-center rounded-full text-base font-medium leading-none text-canvas"
            :class="style.bg">{{ initial }}</span>
        <p class="qd-name m-0 flex min-w-0 items-center gap-1.5 text-base leading-snug text-ink">
            <span class="truncate">{{ name || '等待加入…' }}</span>
            <span v-if="isMe" class="shrink-0 text-brand-ink">你</span>
        </p>
        <p class="qd-sub m-0 min-w-0 text-base leading-snug text-ink-faint">
            <template v-if="out">已退場</template>
            <template v-else-if="!online">離線</template>
            <template v-else-if="outcome">{{ outcome }}</template>
            <template v-else-if="skipped">無路可走，已跳過</template>
            <template v-else>{{ idleText }}</template>
            <template v-if="showDist && dist >= 0 && !out"> · 最短 {{ dist }} 步</template>
        </p>
        <p class="qd-walls m-0 text-right leading-none text-ink">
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
    // 4 人局座位方位（下方／左方…）；2 人局傳空字串
    position: { type: String, default: '' },
    // 剛被自動跳過（無路可走）
    skipped: { type: Boolean, default: false },
    // 結算後顯示的結果文字（獲勝／落敗）；空字串 = 對局中
    outcome: { type: String, default: '' },
})

const style = computed(() => SEAT_STYLES[props.seat] ?? SEAT_STYLES[0])
const goalText = computed(() => GOAL_TEXT[props.goal] ?? '')
// 4 人局把方位與目標邊濃縮成「左方 → 右緣」（卡片窄，不單靠顏色辨識座位）；輪到的人由外框與狀態列標示
const idleText = computed(() => {
    if (props.position) return `${props.position} → ${goalText.value}`
    return props.active ? '下棋中' : `目標${goalText.value}`
})
</script>

<style scoped>
.qd-card { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: 'dot name walls' 'dot sub walls'; }
.qd-dot { grid-area: dot; margin-right: 0; }
.qd-name { grid-area: name; }
.qd-sub { grid-area: sub; }
.qd-walls { grid-area: walls; padding-left: 0.5rem; }
/* 手機 4 人局：副標跨過色點那一欄，才放得下「左方 → 右緣」 */
@media (max-width: 639.98px) {
    .qd-card--four { grid-template-areas: 'dot name walls' 'sub sub walls'; row-gap: 0.25rem; }
}
</style>
