// 猜題者打字時把目前內容送給提示者看
import { watch, onUnmounted } from 'vue'

// 伺服器每條連線有限流（lib/socketGuard.js），節流到每秒 5 次，才不會把「送出答案」擠掉
const SEND_EVERY_MS = 200

export function useCsDraftShare({ guessInput, canShare, send }) {
    let timer = null
    let lastSent = ''

    function flush() {
        timer = null
        if (!canShare() || guessInput.value === lastSent) return
        lastSent = guessInput.value
        send(lastSent)
        timer = setTimeout(flush, SEND_EVERY_MS) // 冷卻期間又打了字，結束時補送最新內容
    }

    watch(guessInput, () => { if (!timer) flush() })
    // 換階段時伺服器與提示者都從空白開始
    watch(canShare, () => { lastSent = '' })
    onUnmounted(() => clearTimeout(timer))
}
