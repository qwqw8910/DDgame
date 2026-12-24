<template>
    <TabsTrigger :value="tab.id"
        class="relative min-h-10 cursor-pointer rounded-full border-0 bg-transparent text-base text-ink-muted transition-colors duration-150 data-[state=active]:bg-ink data-[state=active]:text-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        {{ tab.label }}
        <span v-if="badge && !active" :class="['pointer-events-none absolute rounded-full bg-brand', BADGE_CLASS[badge.kind]]">
            <template v-if="badge.kind === 'count'">{{ badge.count }}</template>
            <span class="sr-only">（{{ badge.label }}）</span>
        </span>
    </TabsTrigger>
</template>

<script setup>
// 一顆分頁按鈕＋提醒標記（標記的意思見 composables/useSmTabBadges.js）
import { TabsTrigger } from 'reka-ui'

defineProps({
    tab: { type: Object, required: true },     // { id, label }
    badge: { type: Object, default: null },    // { kind, count?, label }
    active: { type: Boolean, default: false }, // 正在看的分頁不用提醒
})

const BADGE_CLASS = {
    count: 'top-0.5 right-1 grid h-5 min-w-5 place-items-center px-1 text-xs font-semibold tabular-nums text-on-brand',
    action: 'top-1.5 right-2 size-2.5 ring-2 ring-raised motion-safe:animate-pulse',
    dot: 'top-1.5 right-2 size-2',
}
</script>
