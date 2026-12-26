<template>
    <!--
      layout：
        info    電腦版：放進頂列左上角的一行資訊（劇本・階段、提示、倒數）
        actions 電腦版：中間欄最下面的按鈕列，佔自己的位置，不蓋住內容
        dock    手機／平板：固定在畫面底部的操作列（倒數＋主要按鈕＋房主選單），往下捲也按得到
      手機上方的進度卡是 SmStageCard。
    -->
    <!-- 手機底部操作列：倒數／準備人數在左，主要按鈕在右，房主的其他操作收進「⋯」 -->
    <div v-if="layout === 'dock' && (hasActions || view.endsAt)"
        class="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div role="toolbar" aria-label="進度操作"
            class="pointer-events-auto mx-auto flex max-w-3xl items-center gap-2 rounded-full bg-raised/95 py-2 pr-2 pl-4 max-[379px]:gap-1.5 max-[379px]:pl-3 shadow-[0_8px_30px_rgb(0_0_0/0.35)] ring-1 ring-hairline backdrop-blur-md">
            <SmTimer :ends-at="view.endsAt" size="text-xl" />
            <div class="flex min-w-0 flex-1 text-sm text-ink-muted">
                <SmReadyList v-if="awaitingReady" :view="view" :label="dockStatus" />
                <span v-else class="truncate text-sm">{{ dockStatus }}</span>
            </div>
            <button v-for="b in primaryButtons" :key="b.key" type="button" :class="[b.cls, 'shrink-0 whitespace-nowrap max-[379px]:px-3.5']" :aria-pressed="b.pressed" @click="b.run">{{ b.label }}</button>
            <DropdownMenuRoot v-if="menuItems.length" :modal="false">
                <DropdownMenuTrigger aria-label="房主操作"
                    class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-fill text-xl leading-none text-ink transition-colors hover:bg-hairline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand data-[state=open]:bg-hairline">
                    ⋯
                </DropdownMenuTrigger>
                <DropdownMenuPortal>
                    <DropdownMenuContent side="top" align="end" :side-offset="10" :collision-padding="12"
                        class="z-50 flex min-w-44 flex-col gap-1 rounded-tile bg-raised p-1.5 shadow-[0_8px_30px_rgb(0_0_0/0.45)] ring-1 ring-hairline">
                        <DropdownMenuItem v-for="b in menuItems" :key="b.key"
                            :class="['flex min-h-11 cursor-pointer items-center rounded-inset px-3 text-base outline-none data-[highlighted]:bg-fill', b.danger ? 'text-brand-ink' : 'text-ink']"
                            @select="b.run">{{ b.label }}</DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenuPortal>
            </DropdownMenuRoot>
        </div>
    </div>

    <div v-else-if="layout === 'info'" class="flex min-w-0 flex-1 items-center gap-4" aria-label="目前進度">
        <div class="min-w-0 flex-1">
            <p class="m-0 truncate leading-snug">
                <span :class="['text-lg text-ink', titleFont]">{{ title }}</span>
                <span class="ml-2 text-base text-ink-muted">{{ eyebrow }}</span>
            </p>
            <p v-if="hint" class="m-0 truncate text-base leading-snug text-ink-muted" :title="hint" aria-live="polite"><SmText :text="hint" /></p>
        </div>
        <SmTimer :ends-at="view.endsAt" size="text-2xl" />
    </div>

    <div v-else-if="layout === 'actions' && hasActions" role="toolbar" aria-label="進度操作"
        class="mt-3 flex shrink-0 flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-tile bg-raised p-2 shadow-(--shadow-tile)">
        <div v-for="(group, i) in buttonGroups" :key="i" class="flex items-center gap-2 text-base">
            <template v-for="b in group" :key="b.key">
                <SmReadyList v-if="b.key === 'count' && awaitingReady" :view="view" :label="b.text" />
                <span v-else-if="b.text" class="whitespace-nowrap text-base text-ink-muted">{{ b.text }}</span>
                <button v-else type="button" :class="[b.cls, 'whitespace-nowrap']" :aria-pressed="b.pressed" @click="b.run">{{ b.label }}</button>
            </template>
        </div>
    </div>
</template>

<script setup>
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem } from 'reka-ui'
import SmReadyList from './SmReadyList.vue'
import SmText from '../common/SmText.vue'
import SmTimer from '../common/SmTimer.vue'
import { useStageBar } from '../../composables/useStageBar.js'

const props = defineProps({
    view: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
    myId: { type: String, default: '' },
    layout: { type: String, required: true }, // info | actions | dock（見上方說明）
})
const emit = defineEmits(['ready', 'next', 'briefNext', 'extend', 'abort', 'goVote'])

const {
    eyebrow, title, titleFont, hint,
    buttonGroups, hasActions, primaryButtons, menuItems, dockStatus, awaitingReady,
} = useStageBar(props, emit)
</script>
