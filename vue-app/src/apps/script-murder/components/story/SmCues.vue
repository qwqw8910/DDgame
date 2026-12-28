<template>
    <!-- 只給自己看的提醒（手冊的 cues，例如偵探怎麼主持）：和要說出口的台詞分開，免得照著唸出來 -->
    <div v-if="lines.length" class="rounded-inset bg-fill px-4 py-3">
        <p class="m-0 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="text-base font-semibold text-ink">給你的提醒</span>
            <span :class="['shrink-0 rounded-full px-2.5 py-0.5 text-sm leading-snug font-medium', hint.cls]">{{ hint.label }}</span>
            <span class="text-sm text-ink-muted">{{ hint.note }}</span>
        </p>
        <ul class="mt-2 mb-0 mx-0 flex list-none flex-col gap-2 p-0">
            <li v-for="(line, i) in lines" :key="i" class="max-w-[40em] text-base leading-relaxed text-ink"><SmText :text="line" /></li>
        </ul>
    </div>
</template>

<script setup>
import SmText from '../common/SmText.vue'
import { sectionHint } from '../../data/bookHints.js'

defineProps({ lines: { type: Array, default: () => [] } })
const hint = sectionHint('cues', false)
</script>
