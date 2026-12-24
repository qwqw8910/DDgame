<template>
    <!-- ── 題庫用完：房主決定是否重複出題 ── -->
    <CsDialog v-if="poolExhausted" icon="📚" title="題庫用完了" max-width="360px"
        :message="isHost
            ? '可以重新洗牌讓題目重複出現，或直接結束本局。'
            : '等待房主決定要重複出題，還是結束本局…'"
        cancel-text="結束本局" :confirm-text="isHost ? '重複出題' : ''"
        @cancel="emit('decide-pool', false)" @confirm="emit('decide-pool', true)" />

    <!-- ── 退出房間確認框 ── -->
    <CsDialog v-if="asking === 'exit'" icon="🚪" title="離開房間？" confirm-text="確定離開"
        message="離開後將回到入口，你的座位與進度會清除，再進來會是全新的玩家。"
        @dismiss="close" @cancel="close" @confirm="confirm" />

    <!-- ── 重新一局確認框 ── -->
    <CsDialog v-if="asking === 'restart'" icon="🔄" title="重新一局？" confirm-text="重新一局"
        message="房內所有人都會留下並回到等待大廳，本局進度作廢；等新朋友加入後，由房主再按開始。"
        @dismiss="close" @cancel="close" @confirm="confirm" />
</template>

<script setup>
// 默契字囊團 — 房間頁所有需要玩家決定的視窗；asking 是目前在問的事（'' | 'exit' | 'restart'）
import CsDialog from './CsDialog.vue'

defineProps({
    poolExhausted: { type: Boolean, default: false },
    isHost: { type: Boolean, default: false },
})
const asking = defineModel('asking', { type: String, default: '' })
const emit = defineEmits(['decide-pool', 'exit', 'restart'])

function close() { asking.value = '' }
function confirm() {
    const action = asking.value
    close()
    emit(action)
}
</script>
