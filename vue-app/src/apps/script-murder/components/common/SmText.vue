<template>
    <!-- 文字裡的角色名稱（含簡稱、稱謂）套上固定顏色（顏色之外名稱本身就是文字，不只靠顏色辨識）；
         每段文字第一次提到某角色時，後面補上扮演者暱稱，不用記誰演誰；
         劇本文字裡用 **…** 包起來的是重點：紅字粗體加淡紅底（不只靠顏色，也和死者名字的紅色分得開） -->
    <template v-for="(p, i) in parts" :key="i">
        <template v-if="p.color">
            <span :class="p.mark ? 'sm-mark font-bold' : 'font-medium'" :style="{ color: `var(--sm-${p.color})` }" :title="p.who || undefined">{{ p.text }}</span>
            <span v-if="p.nick" :class="['font-text text-[0.85em] font-normal tracking-normal opacity-70', p.mark && 'sm-mark']">（{{ p.nick }}）</span>
        </template>
        <strong v-else-if="p.mark" class="sm-mark">{{ p.text }}</strong>
        <template v-else>{{ p.text }}</template>
    </template>
</template>

<script setup>
import { computed, inject } from 'vue'
import { SM_NAMES, SM_CAST, splitNames } from '../../data/roleColors.js'

const props = defineProps({
    text: { type: [String, Number], default: '' },
    nick: { type: Boolean, default: true }, // 旁邊已經寫出扮演者時關掉，避免重複
})
const index = inject(SM_NAMES, null)
const cast = inject(SM_CAST, null)

// 先依 **…** 切成重點／非重點，再各自拆出角色名稱
const splitMarks = s => String(s ?? '').split('**').map((text, i) => ({ text, mark: i % 2 === 1 })).filter(seg => seg.text)

const parts = computed(() => {
    const out = splitMarks(props.text).flatMap(seg => splitNames(seg.text, index?.value).map(p => ({ ...p, mark: seg.mark })))
    const names = cast?.value
    if (!names?.size) return out
    const seen = new Set()
    for (const p of out) {
        const who = p.roleId ? names.get(p.roleId) : ''
        if (!who) continue
        p.who = `${who} 扮演`
        if (props.nick && !seen.has(p.roleId)) { p.nick = who; seen.add(p.roleId) }
    }
    return out
})
</script>

<style>
/* 深色（預設）：300 色階，對 #1C1917 皆 > 8:1 */
:root, .sm-on-dark {
    --sm-c0: #7DD3FC; --sm-c1: #F0ABFC; --sm-c2: #FCD34D; --sm-c3: #6EE7B7;
    --sm-c4: #C4B5FD; --sm-c5: #FDBA74; --sm-c6: #5EEAD4; --sm-c7: #BEF264;
    --sm-victim: #FCA5A5;
    --sm-mark: #F87171; --sm-mark-bg: rgb(248 113 113 / 0.14);
}
/* 淺色：700 色階，對白底皆 > 4.5:1 */
[data-theme="light"] {
    --sm-c0: #0369A1; --sm-c1: #A21CAF; --sm-c2: #B45309; --sm-c3: #047857;
    --sm-c4: #6D28D9; --sm-c5: #C2410C; --sm-c6: #0F766E; --sm-c7: #4D7C0F;
    --sm-victim: #B91C1C;
    --sm-mark: #DC2626; --sm-mark-bg: rgb(220 38 38 / 0.08);
}
[data-theme="light"] .sm-on-dark {
    --sm-c0: #7DD3FC; --sm-c1: #F0ABFC; --sm-c2: #FCD34D; --sm-c3: #6EE7B7;
    --sm-c4: #C4B5FD; --sm-c5: #FDBA74; --sm-c6: #5EEAD4; --sm-c7: #BEF264;
    --sm-victim: #FCA5A5;
    --sm-mark: #F87171; --sm-mark-bg: rgb(248 113 113 / 0.14);
}
/* 重點：紅字粗體＋淡紅底＋字底下往下滴的血。
   血是一張橫向重複的 SVG（一條血線＋長短不一的血滴），出現時從短拉長、像血慢慢流下來；
   換行時每行各自收邊、各自有血滴。減少動態效果時直接停在流完的樣子 */
.sm-mark {
    --sm-drip-h: 0.55em;
    color: var(--sm-mark);
    font-weight: 700;
    text-shadow: 0 0.05em 0 rgb(127 29 29 / 0.55);
    background-color: var(--sm-mark-bg);
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 14' preserveAspectRatio='none'%3E%3Cpath fill='%23B91C1C' fill-opacity='.85' d='M0 0H40V2.5H37.5V9a1.2 1.2 0 0 1-2.4 0V2.5H30.6V6a.8.8 0 0 1-1.6 0V2.5H19.6V12.5a1.5 1.5 0 0 1-3 0V2.5H7V9a1 1 0 0 1-2 0V2.5H0Z'/%3E%3C/svg%3E");
    background-repeat: repeat-x;
    background-position: left bottom;
    background-size: 2.6em var(--sm-drip-h);
    border-radius: 0.2em 0.2em 0 0;
    padding: 0 0.15em 0.4em;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
    animation: sm-bleed 2.4s cubic-bezier(0.55, 0, 0.75, 1) both;
}
/* 血線頂端固定在字底下，只讓血滴往下伸長 */
@keyframes sm-bleed {
    from { background-size: 2.6em 0.12em; background-position: left 0 bottom calc(var(--sm-drip-h) - 0.12em); }
    to { background-size: 2.6em var(--sm-drip-h); background-position: left 0 bottom 0; }
}
@media (prefers-reduced-motion: reduce) {
    .sm-mark { animation: none; }
}
</style>
