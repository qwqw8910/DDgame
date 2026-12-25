<template>
    <!-- 手機頂列的「更多」：邀請、規則、序章、聲音收在這裡，頂列才放得下目前進度。
         焦點、Esc、點外面關閉由 reka-ui 處理 -->
    <PopoverRoot v-model:open="open">
        <PopoverTrigger aria-label="更多" title="更多" :class="[btnClass, '-ml-1', open && 'bg-fill text-ink']"><RoomIcon name="more" /></PopoverTrigger>
        <PopoverPortal>
            <PopoverContent aria-label="更多" side="bottom" align="end" :side-offset="6" :collision-padding="12"
                class="z-50 flex max-h-(--reka-popover-content-available-height) w-[min(18rem,calc(100vw-24px))] flex-col gap-1 overflow-y-auto rounded-tile bg-raised p-1.5 font-text text-ink shadow-[0_8px_30px_rgb(0_0_0/0.45)] ring-1 ring-hairline outline-none"
                @close-auto-focus="onCloseFocus">
                <button type="button" :class="itemCls" @click="pick('invite')">
                    <RoomIcon name="link" /><span class="flex-1">複製邀請連結</span>
                    <span class="font-mono text-sm tracking-[0.12em] text-ink-muted"><span class="sr-only">房號 </span>{{ roomId }}</span>
                </button>
                <button type="button" :class="itemCls" @click="pick('guide')"><RoomIcon name="book" />規則說明</button>
                <button v-if="hasPrologue" type="button" :class="itemCls" @click="pick('prologue')"><RoomIcon name="scroll" />重看序章</button>
                <SmSoundControls class="mt-1 border-t border-hairline px-3 pt-3 pb-2" />
            </PopoverContent>
        </PopoverPortal>
    </PopoverRoot>
</template>

<script setup>
import { ref } from 'vue'
import { PopoverRoot, PopoverTrigger, PopoverPortal, PopoverContent } from 'reka-ui'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import SmSoundControls from './SmSoundControls.vue'

defineProps({
    btnClass: { type: String, default: '' },
    roomId: { type: String, default: '' },
    hasPrologue: { type: Boolean, default: false }, // 遊戲開始後才能重看序章
})
const emit = defineEmits(['invite', 'guide', 'prologue'])

const itemCls = 'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-inset border-0 bg-transparent px-3 text-left text-base text-ink transition-colors duration-150 hover:bg-fill focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand'

const open = ref(false)
// 規則、序章會開另一個視窗：關選單時不要把焦點搶回按鈕
let opensDialog = false
function pick(what) {
    opensDialog = what !== 'invite'
    open.value = false
    emit(what)
}
function onCloseFocus(e) {
    if (opensDialog) e.preventDefault()
    opensDialog = false
}
</script>
