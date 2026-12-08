<!-- 每題回顧：每輪的同詞組、落單與空白。結算頁與遊戲中的觀戰者共用 -->
<template>
    <details v-if="rounds.length" :open="!collapsed" :class="tile">
        <summary :class="[sectionTitle, 'cursor-pointer']">每題回顧</summary>
        <div class="mt-4 flex flex-col gap-2">
            <details v-for="(r, i) in rounds" :key="i" :open="i === rounds.length - 1"
                class="rounded-inset bg-fill px-4 py-3">
                <summary class="cursor-pointer text-lg text-ink">{{ title(r, i) }}</summary>
                <ul v-if="groupsOf(r).length" class="m-0 mt-3 flex list-none flex-wrap gap-2 p-0">
                    <li v-for="g in groupsOf(r)" :key="g.index" class="rounded-inset border-2 px-3 py-1.5 text-base text-ink"
                        :style="{ borderColor: g.color, background: `color-mix(in srgb, ${g.color} 14%, transparent)` }">
                        <b class="font-display text-xl font-normal">{{ g.word }}</b>
                        <span class="ml-1.5 text-ink-muted">{{ g.members }}</span>
                    </li>
                </ul>
                <p v-if="restOf(r).length" class="m-0 mt-3 text-base leading-relaxed text-ink-muted">
                    <span class="text-ink-faint">落單與空白：</span>
                    <span v-for="x in restOf(r)" :key="x.id" class="mr-3 inline-block">{{ x.name }}：{{ x.word || '—' }}</span>
                </p>
                <p v-if="!groupsOf(r).length && !restOf(r).length" class="m-0 mt-3 text-base text-ink-faint">這一輪沒有紀錄</p>
            </details>
        </div>
    </details>
</template>

<script setup>
import { GROUP_COLORS } from '../data/constants.js'
import { tile, sectionTitle } from '../data/ui.js'

const props = defineProps({
    rounds: { type: Array, required: true },       // view.rounds
    names: { type: Object, required: true },
    myId: { type: String, default: '' },
    collapsed: { type: Boolean, default: false },  // 整塊預設收合（觀戰者用）
})

const nameOf = id => (id === props.myId ? '你' : (props.names[id] ?? '?'))

function title(r, i) {
    if (r.kind === 'converge') return `終局第 ${r.attempt} 次`
    if (r.kind === 'chain') return `接龍第 ${i + 1} 輪`
    return r.prompt ?? `第 ${i + 1} 輪`
}

// 兩人以上同詞才成組；index 與揭曉畫面用同一個，群組色才會一致
function groupsOf(r) {
    return r.groups
        .map((members, index) => ({ index, members, word: r.words[members[0]] }))
        .filter(g => g.members.length >= 2)
        .map(g => ({ index: g.index, word: g.word, color: GROUP_COLORS[g.index % GROUP_COLORS.length], members: g.members.map(nameOf).join('、') }))
}

function restOf(r) {
    const inGroup = new Set(r.groups.filter(g => g.length >= 2).flat())
    return Object.keys(r.words).filter(id => !inGroup.has(id)).map(id => ({ id, name: nameOf(id), word: r.words[id] }))
}
</script>
