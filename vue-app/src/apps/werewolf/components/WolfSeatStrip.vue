<template>
    <!--
      座位條（3D 模式的選人入口）：「號碼 + 暱稱」按鈕，不用轉頭就點得到每個人，等於 2D 盤面的縮小版。
      窄螢幕且超過 6 人時排成兩列（每列最多 6 顆），不橫向捲動，所有人一眼看得到；寬螢幕排成一列。
      鍵盤：整排是一個工具列（Tab 進出一次），方向鍵／Home／End 移動，Enter / 空白鍵 = 點座位。觸控目標 ≥ 44px。
    -->
    <div class="@container shrink-0">
        <div ref="rootEl" role="toolbar" aria-label="座位條" aria-orientation="horizontal"
            class="ww-strip grid gap-1 py-1" :style="{ '--n': items.length, '--narrow': Math.min(items.length, 6) }" @keydown="onKey">
            <button v-for="(it, i) in items" :key="it.seat.id" :ref="el => setBtn(i, el)" type="button"
                :tabindex="i === focusIdx ? 0 : -1" :aria-label="it.aria" :aria-pressed="it.selectable ? it.selected : undefined"
                class="relative flex h-11 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 overflow-hidden rounded-inset border-0 px-0.5 text-ink transition-[background-color,box-shadow,opacity,scale] duration-150 ease-soft active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand motion-reduce:transition-none"
                :class="[it.seat.alive ? 'bg-raised' : 'bg-raised/50 opacity-60', ring(it), 'hover:bg-fill']"
                @focus="focusIdx = i" @click="emit('seat-click', it.seat)">
                <span class="flex items-center gap-1">
                    <!-- 角色顏色小圓點：和 3D 裡的角色對得起來 -->
                    <span class="size-2.5 shrink-0 rounded-full ring-1 ring-black/40" :style="{ background: hexOf(it.look.color) }" aria-hidden="true"></span>
                    <span class="text-base font-bold leading-none tabular-nums">{{ it.seat.seatNo }}</span>
                    <WwIcon v-if="it.revealing" kind="role" :id="it.seat.role" :size="16" />
                    <WwIcon v-else-if="!it.seat.alive" kind="icon" id="dead" :size="14" />
                    <WwIcon v-else-if="it.speaking" kind="icon" id="speaking" :size="14" class="animate-pulse motion-reduce:animate-none" />
                    <span v-else-if="it.voted" class="text-sm leading-none text-success-text" aria-hidden="true">✓</span>
                </span>
                <span class="w-full truncate text-center text-sm leading-none" :class="it.isMe ? 'font-medium text-brand-ink' : 'text-ink-muted'">{{ it.revealing ? (it.status.short ?? '') : it.isMe ? '我' : it.seat.nickname }}</span>
                <span v-if="it.count" class="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-brand px-1 text-sm font-bold leading-4 text-on-brand">{{ it.count }}</span>
            </button>
        </div>
    </div>
</template>

<script setup>
import { ref, nextTick } from 'vue'
import WwIcon from './WwIcon.vue'
import { COLOR_HEX } from '../data/looks.js'

// items：由 WolfCampfire 算好的座位資料 { seat, look, isMe, speaking, acting, voted, selectable, selected, count, revealing, status, aria }
// 結算翻牌時，每格直接顯示身份圖示 + 名稱（手機上主要讀身份的地方；3D 標籤那時只留圖示）
const props = defineProps({
    items: { type: Array, required: true },
})
const emit = defineEmits(['seat-click'])

const rootEl = ref(null)
const focusIdx = ref(0)
const btns = []
const setBtn = (i, el) => { btns[i] = el }
const hexOf = c => COLOR_HEX[c] ?? '#888'

const ring = (it) => {
    if (it.selected) return 'shadow-[0_0_0_3px_var(--color-brand)]'
    if (it.speaking || it.acting) return 'shadow-[0_0_0_2px_var(--color-lemon)]'
    if (it.selectable) return 'shadow-[0_0_0_2px_var(--color-brand)]'
    if (it.isMe) return 'shadow-[0_0_0_2px_var(--color-ink-faint)]'
    return 'shadow-(--shadow-tile)'
}

function onKey(e) {
    const n = props.items.length
    let next = null
    if (e.key === 'ArrowRight') next = (focusIdx.value + 1) % n
    else if (e.key === 'ArrowLeft') next = (focusIdx.value - 1 + n) % n
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = n - 1
    if (next === null) return
    e.preventDefault()
    focusIdx.value = next
    nextTick(() => btns[next]?.focus())
}

</script>

<style scoped>
/* 預設（窄）：最多 6 欄，7～12 人自然變兩列；容器夠寬（≥ 640px）才全部排一列 */
.ww-strip { grid-template-columns: repeat(var(--narrow), minmax(0, 1fr)); }
@container (min-width: 640px) {
    .ww-strip { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
}
</style>
