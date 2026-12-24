<template>
    <!--
      layout：
        tile    手機／平板：一張卡片，資訊＋按鈕
        info    電腦版：放進頂列左上角的一行資訊（劇本・階段、提示、倒數）
        actions 電腦版：浮在畫面下方正中央的按鈕列
        dock    手機／平板：固定在畫面底部的操作列（倒數＋主要按鈕＋房主選單），往下捲也按得到
    -->
    <section v-if="layout === 'tile'" :class="[tile, 'flex flex-col gap-3']" aria-label="目前進度">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
                <p class="m-0 text-sm text-ink-muted">{{ eyebrow }}</p>
                <h2 :class="['m-0 text-2xl text-ink', titleFont]">{{ title }}</h2>
            </div>
        </div>
        <p v-if="hint" class="m-0 text-base leading-relaxed text-ink-muted" aria-live="polite"><SmText :text="hint" /></p>
    </section>

    <!-- 手機底部操作列：倒數／準備人數在左，主要按鈕在右，房主的其他操作收進「⋯」 -->
    <div v-else-if="layout === 'dock' && (hasActions || remaining !== null)"
        class="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div role="toolbar" aria-label="進度操作"
            class="pointer-events-auto mx-auto flex max-w-3xl items-center gap-2 rounded-full bg-raised/95 py-2 pr-2 pl-4 shadow-[0_8px_30px_rgb(0_0_0/0.35)] ring-1 ring-hairline backdrop-blur-md">
            <p v-if="remaining !== null" class="m-0 shrink-0 font-text text-xl font-medium tabular-nums" :class="remaining <= 30 ? 'text-brand' : 'text-ink'"
                role="timer" :aria-label="`剩餘 ${remainingText}`">{{ remainingText }}</p>
            <p class="m-0 min-w-0 flex-1 truncate text-sm text-ink-muted">{{ dockStatus }}</p>
            <button v-for="b in primaryButtons" :key="b.key" type="button" :class="[b.cls, 'shrink-0 whitespace-nowrap']" :aria-pressed="b.pressed" @click="b.run">{{ b.label }}</button>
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
        <p v-if="remaining !== null" class="m-0 shrink-0 font-text text-2xl font-medium tabular-nums" :class="remaining <= 30 ? 'text-brand' : 'text-ink'"
            role="timer" :aria-label="`剩餘 ${remainingText}`">{{ remainingText }}</p>
    </div>

    <div v-else-if="layout === 'actions' && hasActions" role="toolbar" aria-label="進度操作"
        class="fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-raised/95 py-2 pr-2 pl-4 shadow-[0_8px_30px_rgb(0_0_0/0.18)] ring-1 ring-hairline backdrop-blur-md">
        <template v-for="b in buttons" :key="b.key">
            <span v-if="b.key === 'gap'" class="mx-1 h-6 w-px bg-hairline" aria-hidden="true" />
            <span v-else-if="b.text" class="whitespace-nowrap text-base text-ink-muted">{{ b.text }}</span>
            <button v-else type="button" :class="[b.cls, 'whitespace-nowrap']" :aria-pressed="b.pressed" @click="b.run">{{ b.label }}</button>
        </template>
    </div>
</template>

<script setup>
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem } from 'reka-ui'
import SmText from '../common/SmText.vue'
import { useStageBar } from '../../composables/useStageBar.js'
import { tile } from '../../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    now: { type: Number, required: true },
    isHost: { type: Boolean, default: false },
    myId: { type: String, default: '' },
    layout: { type: String, default: 'tile' }, // tile | info | actions | dock（見上方說明）
})
const emit = defineEmits(['ready', 'next', 'briefNext', 'extend', 'abort'])

const {
    eyebrow, title, titleFont, hint, remaining, remainingText,
    buttons, hasActions, primaryButtons, menuItems, dockStatus,
} = useStageBar(props, emit)
</script>
