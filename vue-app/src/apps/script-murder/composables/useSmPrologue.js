// 劇本殺 — 故事前導：每局進入閱讀階段時跳一次；看過就記在 sessionStorage，重新整理不會再跳
import { ref } from 'vue'
import { useSmStepChange } from './useSmStepChange.js'

/**
 * @param {import('vue').Ref<object|null>} view
 * @param {() => string} roomId
 */
export function useSmPrologue(view, roomId) {
    const showPrologue = ref(false)
    const key = () => `sm-prologue:${roomId()}:${view.value?.gameNo}`
    function seen() {
        try { return sessionStorage.getItem(key()) === '1' } catch { return false }
    }
    function markPrologueSeen() {
        try { sessionStorage.setItem(key(), '1') } catch { /* 略過 */ }
    }
    useSmStepChange(view, (v) => { showPrologue.value = v.phase === 'reading' && !!v.script?.prologue?.length && !seen() })
    return { showPrologue, markPrologueSeen }
}
