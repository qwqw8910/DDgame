<template>
    <!-- 焦點陷阱、Esc 取消、焦點歸還由 reka-ui AlertDialog 處理；開啟時焦點落在「取消」 -->
    <AlertDialogRoot :open="confirmState.open" @update:open="open => { if (!open) settleConfirm(false) }">
        <AlertDialogPortal>
            <AlertDialogOverlay class="fixed inset-0 z-[300] bg-black/60 backdrop-blur-sm" />
            <AlertDialogContent
                class="fixed top-1/2 left-1/2 z-[301] w-[min(360px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-tile bg-raised p-6 font-text text-ink shadow-(--shadow-tile-hover) outline-none">
                <AlertDialogTitle class="m-0 font-display text-xl font-normal text-ink">{{ confirmState.title }}</AlertDialogTitle>
                <AlertDialogDescription class="m-0 mt-2 text-base leading-relaxed text-ink-muted" :class="{ 'sr-only': !confirmState.message }">
                    {{ confirmState.message || confirmState.title }}
                </AlertDialogDescription>
                <div class="mt-6 flex justify-end gap-3">
                    <AlertDialogCancel :class="[btn, 'bg-fill text-ink']">{{ confirmState.cancelText }}</AlertDialogCancel>
                    <button type="button" :class="[btn, confirmState.danger ? 'bg-ruby text-on-brand' : 'bg-brand text-on-brand']"
                        @click="settleConfirm(true)">{{ confirmState.confirmText }}</button>
                </div>
            </AlertDialogContent>
        </AlertDialogPortal>
    </AlertDialogRoot>
</template>

<script setup>
import { onUnmounted } from 'vue'
import {
    AlertDialogRoot, AlertDialogPortal, AlertDialogOverlay, AlertDialogContent,
    AlertDialogTitle, AlertDialogDescription, AlertDialogCancel,
} from 'reka-ui'
import { confirmState, settleConfirm } from '@/shared/composables/useConfirm.js'

const btn = 'inline-flex h-11 min-w-24 cursor-pointer items-center justify-center rounded-full border-0 px-5 text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'

// 換頁時還沒回答的問題一律取消，避免 Promise 懸著、下一頁又跳出來
onUnmounted(() => settleConfirm(false))
</script>
