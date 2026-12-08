// 月夜村莊 — Toast，以及會跳 Toast 的通知（伺服器通知 / 錯誤、夜間預測結果）
// state / roomState 是 reactive 物件；me 是 computed；回傳的 toast 是 ref。
import { ref, watch, onUnmounted } from 'vue'

export function useWwToast({ state, roomState, me, clearNotice, clearError }) {
    const toast = ref({ show: false, msg: '', type: '' })
    let _toastTimer = null
    function showToast(msg, type = '', duration = 3000) {
        toast.value = { show: true, msg, type }
        clearTimeout(_toastTimer)
        _toastTimer = setTimeout(() => { toast.value.show = false }, duration)
    }

    watch(() => me.value?.guessLast, (g, old) => {
        if (g && (!old || old.round !== g.round)) showToast(g.hit ? '🔮 你猜中了！' : '🔮 這次沒猜中', g.hit ? 'success' : 'info')
    })
    watch(() => state.notice, (msg) => {
        if (msg) { showToast(msg, 'info', 4500); clearNotice() }
    })
    watch(() => state.error, (msg) => {
        if (msg && roomState.room) { showToast(msg, 'error'); clearError() }
    })

    onUnmounted(() => clearTimeout(_toastTimer))

    return { toast, showToast }
}
