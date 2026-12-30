<!-- 視窗外框：標題列固定、內容捲動；焦點陷阱與 Esc 由 reka-ui 處理 -->
<template>
    <DialogRoot v-model:open="open">
        <DialogPortal>
            <DialogOverlay class="fixed inset-0 z-[200] bg-black/60" />
            <DialogContent class="fixed inset-x-0 bottom-0 z-[201] mx-auto flex max-h-[calc(100dvh-24px)] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-raised pb-[env(safe-area-inset-bottom)] font-text text-ink outline-none sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:rounded-3xl"
                @open-auto-focus.prevent="focusSelf" @interact-outside="keepForConfirm">
                <div class="flex flex-none items-center gap-2 border-b border-hairline py-2 pr-2 pl-4">
                    <div class="min-w-0 flex-1">
                        <DialogTitle class="m-0 truncate font-display text-xl leading-tight font-normal" @click="$emit('title-tap')">{{ title }}</DialogTitle>
                        <DialogDescription class="m-0 text-base leading-snug text-ink-muted" :class="!note && 'sr-only'">{{ note || title }}</DialogDescription>
                    </div>
                    <slot name="actions" />
                    <DialogClose class="ng-btn-icon border-0" aria-label="關閉"><NgIcon name="close" /></DialogClose>
                </div>
                <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4"><slot /></div>
                <div v-if="$slots.footer" class="flex flex-none gap-2 border-t border-hairline p-3"><slot name="footer" /></div>
            </DialogContent>
        </DialogPortal>
    </DialogRoot>
</template>

<script setup>
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui'
import NgIcon from './NgIcon.vue'
import { confirmState } from '@/shared/composables/useConfirm.js'

defineProps({ title: { type: String, required: true }, note: { type: String, default: '' } })
defineEmits(['title-tap'])
const open = defineModel('open', { type: Boolean, required: true })

// 焦點放在視窗本身：手機上不會一打開就跳出鍵盤
const focusSelf = e => e.currentTarget?.focus?.()
// 上面還疊著確認視窗時，點它不算點到外面
function keepForConfirm(e) { if (confirmState.value.open) e.preventDefault() }
</script>
