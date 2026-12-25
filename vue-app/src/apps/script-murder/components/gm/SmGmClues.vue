<template>
    <!-- 主持人：整本劇本的線索，依幕次分組；點開看內容，標籤寫目前在誰手上 -->
    <div class="flex flex-col gap-3">
        <section v-for="g in groups" :key="g.act" :class="tile" :aria-labelledby="`${uid}-${g.act}`">
            <h3 :id="`${uid}-${g.act}`" :class="sectionTitle">
                {{ g.title }}<span v-if="g.act === view.actIndex" class="ml-1 text-sm font-normal">・現在</span>
                <span class="ml-2 text-sm font-normal tabular-nums">已出現 {{ g.out }} / {{ g.clues.length }}</span>
            </h3>
            <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
                <li v-for="c in g.clues" :key="c.id">
                    <button type="button" :aria-expanded="opened.has(c.id)"
                        class="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-inset border-0 bg-fill px-3 py-2 text-left transition-colors duration-150 hover:bg-hairline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                        @click="toggle(c.id)">
                        <span class="min-w-0 flex-1">
                            <span class="block text-base text-ink">{{ c.title }}</span>
                            <span class="block text-sm text-ink-muted">{{ whereOf(c) }}</span>
                        </span>
                        <span :class="['shrink-0 text-sm', c.out ? 'font-medium text-ink' : 'text-ink-muted']">{{ statusOf(c) }}</span>
                    </button>
                    <SmClueCard v-if="opened.has(c.id)" class="mt-1.5 max-w-2xl" :clue="c" :script-id="view.script.id" :names="view.names" :pinnable="false" />
                </li>
            </ul>
        </section>
    </div>
</template>

<script setup>
import { computed, reactive, useId } from 'vue'
import SmClueCard from '../clues/SmClueCard.vue'
import { tile, sectionTitle } from '../../data/ui.js'
import { actShortTitle, roleName } from '../../data/view.js'

const props = defineProps({ view: { type: Object, required: true } })
const uid = useId()

const clues = computed(() => props.view.gm.clues)
const groups = computed(() => [...new Set(clues.value.map(c => c.act))].sort((a, b) => a - b).map((act) => {
    const list = clues.value.filter(c => c.act === act)
    return { act, title: actShortTitle(props.view, act), clues: list, out: list.filter(c => c.out).length }
}))

const opened = reactive(new Set())
const toggle = id => (opened.has(id) ? opened.delete(id) : opened.add(id))

// 從哪裡來：主持公布、直接發給某人、深入哪張卡、在哪個地點
function whereOf(c) {
    if (c.prop) return '主持公布'
    if (c.privateTo) return `直接發給${roleName(props.view, c.privateTo)}`
    if (c.deepOf) return `深入調查「${clues.value.find(p => p.id === c.deepOf)?.title ?? ''}」`
    return props.view.script.locations.find(l => l.id === c.location)?.name ?? ''
}
function statusOf(c) {
    if (c.public) return '已公開'
    if (c.out) return `在 ${props.view.names?.[c.owner] ?? '某人'} 手上`
    if (c.act > props.view.actIndex) return '還沒開放'
    return c.prop ? '等一下公布' : '沒人拿到'
}
</script>
