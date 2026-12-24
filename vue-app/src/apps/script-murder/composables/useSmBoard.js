// 劇本殺 — 推理板：嫌疑人 × 動機／時機／手段的勾選、釘住的線索、一句話筆記
// 只存在自己的瀏覽器（localStorage），不會送到伺服器；也不計分、不提示誰可疑。
import { reactive, watch } from 'vue'

// 房間頁 provide，線索卡與推理板共用同一份（觀戰者沒有）
export const SM_BOARD = Symbol('sm-board')

export const BOARD_COLUMNS = [
    { id: 'motive', label: '動機' },
    { id: 'chance', label: '時機' },
    { id: 'means', label: '手段' },
]
// 點格子依序切換
export const BOARD_MARKS = [
    { id: '', symbol: '－', label: '還沒想法' },
    { id: 'maybe', symbol: '？', label: '存疑' },
    { id: 'yes', symbol: '✓', label: '有' },
    { id: 'no', symbol: '✗', label: '排除' },
]

function load(key) {
    let d = null
    try { d = JSON.parse(localStorage.getItem(key)) } catch { /* 壞掉就當空白 */ }
    return { marks: d?.marks ?? {}, pins: d?.pins ?? {}, notes: d?.notes ?? {} }
}

/** @param {import('vue').Ref<string>} storageKey 每一局、每位玩家一份；空字串＝還沒開始，不存 */
export function useSmBoard(storageKey) {
    const data = reactive({ marks: {}, pins: {}, notes: {} })
    // sync：換局的當下就換掉內容，不會把上一局的寫進新的 key
    watch(storageKey, (k) => { Object.assign(data, k ? load(k) : { marks: {}, pins: {}, notes: {} }) }, { immediate: true, flush: 'sync' })
    watch(data, () => {
        if (!storageKey.value) return
        try { localStorage.setItem(storageKey.value, JSON.stringify(data)) } catch { /* 存不了就只留在畫面上 */ }
    }, { deep: true })

    const markOf = (roleId, col) => BOARD_MARKS.find(m => m.id === data.marks[roleId]?.[col]) ?? BOARD_MARKS[0]
    function cycle(roleId, col) {
        const next = BOARD_MARKS[(BOARD_MARKS.indexOf(markOf(roleId, col)) + 1) % BOARD_MARKS.length]
        ;(data.marks[roleId] ??= {})[col] = next.id
    }
    const pinsOf = roleId => data.pins[roleId] ?? []
    const isPinned = (roleId, clueId) => pinsOf(roleId).includes(clueId)
    function togglePin(roleId, clueId) {
        data.pins[roleId] = isPinned(roleId, clueId) ? pinsOf(roleId).filter(id => id !== clueId) : [...pinsOf(roleId), clueId]
    }
    const noteOf = roleId => data.notes[roleId] ?? ''
    const setNote = (roleId, text) => { data.notes[roleId] = text }

    return { markOf, cycle, pinsOf, isPinned, togglePin, noteOf, setNote }
}
