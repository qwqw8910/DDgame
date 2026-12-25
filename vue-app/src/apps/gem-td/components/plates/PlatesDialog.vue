<template>
    <!-- 彈窗外殼：焦點移進來、鍵盤可操作；只有暫停能按 Esc 關掉 -->
    <DialogRoot :open="true">
        <DialogPortal>
            <DialogOverlay class="gt-modal fixed inset-0 z-50 grid touch-pan-y place-items-center overflow-y-auto bg-[rgba(74,44,42,.62)] p-3.5 font-sans text-(--gt-text)">
                <DialogContent :aria-describedby="undefined" class="gtp-rise w-full max-w-[440px] overflow-hidden rounded-[22px] border-3 border-(--gt-ink) bg-(--gt-bg) text-center outline-none"
                    @open-auto-focus="focusMain" @close-auto-focus.prevent @escape-key-down="onEscape" @pointer-down-outside.prevent @interact-outside.prevent>
                    <slot name="top" />
                    <div class="p-5">
                        <DialogTitle class="m-0 font-display leading-tight font-normal" :class="hero ? 'text-[42px] text-(--gt-accent)' : 'text-[32px] text-(--gt-ink)'">{{ title }}</DialogTitle>
                        <slot />
                    </div>
                </DialogContent>
            </DialogOverlay>
        </DialogPortal>
    </DialogRoot>
</template>

<script setup>
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle } from 'reka-ui'

const props = defineProps({
    title: { type: String, required: true },
    hero: { type: Boolean, default: false }, // 標題畫面用大字
    closable: { type: Boolean, default: false },
})
const emit = defineEmits(['close'])

/** 開啟時把焦點放在主要按鈕（data-main），而不是第一個 */
function focusMain(e) {
    const main = e.target?.querySelector?.('[data-main]')
    if (!main) return
    e.preventDefault()
    main.focus({ preventScroll: true })
}
function onEscape(e) {
    e.preventDefault() // 也讓遊戲的鍵盤監聽知道這次 Esc 已經用掉
    if (props.closable) emit('close')
}
</script>
