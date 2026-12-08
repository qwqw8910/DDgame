<template>
    <!-- 遊戲內的確認視窗：取代瀏覽器的 confirm()。按鈕寫成動作本身（例：離開／繼續玩），不用「確定／取消」。
         狀態與 Promise 由共用的 useConfirm 管理（頁面：if (await confirm({ ... })) ...），這裡只負責甜點主題的外觀。
         z-[110]：要蓋在結算視窗（z-100）上面（結算畫面的「離開房間」也走這個確認） -->
    <div v-if="confirmState.open" class="overlay gt-modal z-[110]" @click.self="settleConfirm(false)" @keydown.esc.stop="settleConfirm(false)">
        <div class="gt-dialog flex w-full max-w-[360px] flex-col gap-3 p-5" role="alertdialog" aria-modal="true"
            aria-labelledby="gt-confirm-title" aria-describedby="gt-confirm-text">
            <h2 id="gt-confirm-title" class="m-0 font-sans text-xl font-bold text-(--gt-ink)">{{ confirmState.title }}</h2>
            <p id="gt-confirm-text" class="m-0 leading-snug">{{ confirmState.message }}</p>
            <div class="mt-1 flex gap-2">
                <button ref="cancelEl" class="gt-btn min-w-0 flex-1" @click="settleConfirm(false)">{{ confirmState.cancelText }}</button>
                <button class="gt-btn min-w-0 flex-1" :class="confirmState.danger ? 'gt-btn--danger' : 'gt-btn--lamp'" @click="settleConfirm(true)">{{ confirmState.confirmText }}</button>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, watch, nextTick, onUnmounted } from 'vue'
import { confirmState, settleConfirm } from '@/shared/composables/useConfirm.js'

// 預設把焦點放在安全的那顆（繼續玩），鍵盤使用者按 Enter 不會誤離開
const cancelEl = ref(null)
watch(() => confirmState.value.open, (open) => { if (open) nextTick(() => cancelEl.value?.focus()) })
// 換頁時還沒回答的問題一律取消，避免 Promise 懸著
onUnmounted(() => settleConfirm(false))
</script>
