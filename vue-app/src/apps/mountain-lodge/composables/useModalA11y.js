// 彈窗的鍵盤與焦點處理：開啟時焦點移到 focusRef、Esc 關閉（document 層級，焦點不在彈窗內也有效）、
// 關閉後把焦點還給原本的觸發元素。open 可以是 ref 或 getter；常駐掛載的彈窗（v-if 控制）傳 () => true。
import { watch, nextTick, onUnmounted, toValue } from 'vue'

export function useModalA11y({ open, onClose, focusRef }) {
    let trigger = null

    function onKey(e) {
        if (e.key === 'Escape') { e.stopPropagation(); onClose() }
    }
    function release() {
        document.removeEventListener('keydown', onKey, true)
        const el = trigger
        trigger = null
        if (el && document.contains(el)) el.focus?.()
    }

    watch(() => toValue(open), (isOpen) => {
        if (isOpen) {
            trigger = document.activeElement
            document.addEventListener('keydown', onKey, true)
            nextTick(() => focusRef?.value?.focus?.())
        } else {
            release()
        }
    }, { immediate: true, flush: 'post' })

    onUnmounted(release)
}
