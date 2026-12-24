<template>
    <!-- 風向變化：每位嫌疑人一列，每一欄是一次投票（各幕階段投票＋最終指認）。
         格子裡上方是票數、下方橫條是這次投票的得票占比；本身就是表格，螢幕閱讀器可以逐格讀。
         只用一個顏色（主色）表示多寡，兇手那一列另外用文字標籤標出，不靠顏色。 -->
    <section :class="tile" :aria-labelledby="titleId">
        <h3 :id="titleId" :class="sectionTitle">風向變化</h3>
        <p class="m-0 mb-3 text-sm text-ink-muted">大家在每一幕懷疑誰。橫條是那次投票的得票占比（最終指認含偵探的加權票）。</p>
        <div class="overflow-x-auto">
            <table class="w-full table-fixed border-collapse text-left">
                <thead>
                    <tr>
                        <th scope="col" class="w-[5.5rem] pb-2 text-sm font-medium text-ink-muted"><span class="sr-only">嫌疑人</span></th>
                        <th v-for="c in columns" :key="c.key" scope="col" class="truncate pb-2 pl-2 text-sm font-medium text-ink-muted">{{ c.label }}</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="r in suspects" :key="r.id" :class="['border-t border-hairline', r.id === killerId && 'bg-brand-soft']">
                        <th scope="row" class="py-2 pr-2 font-normal">
                            <span class="block text-base text-ink"><SmText :text="r.name" :nick="false" /></span>
                            <span v-if="r.id === killerId" class="text-xs font-semibold tracking-wider text-brand-ink">兇手</span>
                        </th>
                        <td v-for="c in columns" :key="c.key" class="py-2 pl-2" :title="`${c.label}：${r.name} ${c.counts[r.id] ?? 0} 票（${pct(c, r.id)}%）`">
                            <span class="block text-base tabular-nums" :class="c.counts[r.id] ? 'text-ink' : 'text-ink-faint'">{{ c.counts[r.id] ?? 0 }}</span>
                            <span class="relative mt-1 block h-2 rounded-full bg-fill">
                                <span class="sm-bar absolute inset-y-0 left-0 rounded-full bg-brand" :style="{ width: `${pct(c, r.id)}%` }" />
                            </span>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </section>
</template>

<script setup>
import { computed, useId } from 'vue'
import SmText from '../common/SmText.vue'
import { tile, sectionTitle } from '../../data/ui.js'
import { suspectsOf, actShortTitle } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
})
const titleId = useId()

const suspects = computed(() => suspectsOf(props.view))
const killerId = computed(() => props.view.reveal?.killerRoleId ?? '')
const columns = computed(() => {
    const v = props.view
    const sum = o => Object.values(o).reduce((a, b) => a + b, 0)
    const out = (v.pollHistory ?? []).map(p => ({
        key: `p${p.actIndex}`,
        label: actShortTitle(v, p.actIndex),
        counts: p.counts,
        total: sum(p.counts),
    }))
    const tally = v.reveal?.tally ?? {}
    out.push({ key: 'final', label: '最終', counts: tally, total: sum(tally) })
    return out
})
const pct = (c, id) => (c.total ? Math.round(((c.counts[id] ?? 0) / c.total) * 100) : 0)
</script>

<style scoped>
.sm-bar { animation: sm-bar-grow 900ms cubic-bezier(0.2, 0.8, 0.2, 1) both; transform-origin: left; }
@keyframes sm-bar-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@media (prefers-reduced-motion: reduce) { .sm-bar { animation: none; } }
</style>
