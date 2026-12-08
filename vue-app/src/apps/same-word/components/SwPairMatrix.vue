<template>
    <div>
        <!-- 8 人以上：選一個人，列出他與每個人的默契 -->
        <template v-if="listMode">
            <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="選一個人看他的默契">
                <button v-for="id in ids" :key="id" type="button" role="radio" :aria-checked="focus === id"
                    class="inline-flex min-h-11 cursor-pointer items-center rounded-full border-0 px-4 text-base transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                    :class="focus === id ? 'bg-brand-soft text-ink shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-fill text-ink-muted enabled:hover:bg-hairline'"
                    @click="focus = id">{{ names[id] }}</button>
            </div>
            <ul class="m-0 mt-4 flex list-none flex-col gap-2 p-0">
                <li v-for="row in focusRows" :key="row.id" class="flex items-center gap-3 rounded-inset bg-fill px-4 py-2">
                    <span class="w-24 shrink-0 truncate text-base text-ink">{{ names[row.id] }}</span>
                    <span class="h-2.5 flex-1 overflow-hidden rounded-full bg-hairline">
                        <span class="block h-full rounded-full bg-neon-rose" :style="{ width: `${row.cell.value}%` }"></span>
                    </span>
                    <span class="w-12 shrink-0 text-right text-base tabular-nums text-ink">{{ row.cell.value }}%</span>
                    <span class="w-24 shrink-0 truncate text-base text-ink-muted max-sm:hidden">{{ tierOf(row.cell.tierId).emoji }} {{ tierOf(row.cell.tierId).title }}</span>
                </li>
            </ul>
        </template>

        <!-- 少於 8 人：N×N 熱力圖 -->
        <template v-else>
            <div class="overflow-x-auto">
                <table class="border-collapse text-sm">
                    <thead>
                        <tr>
                            <th class="p-1"></th>
                            <th v-for="id in ids" :key="id" scope="col" class="max-w-16 truncate p-1 font-medium text-ink-muted">{{ names[id] }}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="a in ids" :key="a">
                            <th scope="row" class="max-w-16 truncate p-1 text-right font-medium text-ink-muted">{{ names[a] }}</th>
                            <td v-for="b in ids" :key="b" class="p-0.5">
                                <button v-if="a !== b" type="button"
                                    class="grid size-11 cursor-pointer place-items-center rounded border-0 font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                                    :style="{ background: heatColor(cell(a, b).value) }"
                                    :class="picked && same(picked, a, b) ? 'outline-2 outline-ink' : ''"
                                    :aria-label="`${names[a]} 與 ${names[b]}：${cell(a, b).value}%，${tierOf(cell(a, b).tierId).title}`"
                                    @click="picked = { a, b }">{{ cell(a, b).value }}</button>
                                <span v-else class="grid size-11 place-items-center text-ink-faint">·</span>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <p class="m-0 mt-2 min-h-6 text-base text-ink-muted" aria-live="polite">
                <template v-if="picked">
                    {{ names[picked.a] }} × {{ names[picked.b] }}：
                    {{ tierOf(cell(picked.a, picked.b).tierId).emoji }} {{ tierOf(cell(picked.a, picked.b).tierId).title }}
                    <span>（{{ cell(picked.a, picked.b).total }} 題中有 {{ cell(picked.a, picked.b).count }} 題寫了一樣的詞）</span>
                </template>
                <template v-else>點格子看兩人的稱號</template>
            </p>
        </template>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { heatColor, tierOf } from '../data/constants.js'

const LIST_FROM = 8 // 8 人以上改清單模式（12×12 格子在手機上太小）

const props = defineProps({
    matrix: { type: Array, required: true },
    ids: { type: Array, required: true },
    names: { type: Object, required: true },
    myId: { type: String, default: '' },
})

const picked = ref(null)
const listMode = computed(() => props.ids.length >= LIST_FROM)
// 預設選我；觀戰者選第一位
const focusId = ref(null)
const focus = computed({
    get: () => focusId.value ?? (props.ids.includes(props.myId) ? props.myId : props.ids[0]),
    set: v => { focusId.value = v },
})

const lookup = computed(() => {
    const m = new Map()
    for (const p of props.matrix) { m.set(`${p.a}|${p.b}`, p); m.set(`${p.b}|${p.a}`, p) }
    return m
})
const cell = (a, b) => lookup.value.get(`${a}|${b}`) ?? { value: 0, tierId: 'rivals', count: 0, total: 0 }
const same = (p, a, b) => (p.a === a && p.b === b) || (p.a === b && p.b === a)
const focusRows = computed(() => props.ids
    .filter(id => id !== focus.value)
    .map(id => ({ id, cell: cell(focus.value, id) }))
    .sort((x, y) => y.cell.value - x.cell.value))
</script>
