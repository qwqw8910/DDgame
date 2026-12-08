// 私人備忘（只存在這個瀏覽器）
import { ref, computed, watch } from 'vue'

const NOTES_PREFIX = 'lodge-notes:'
const NOTES_INDEX_KEY = 'lodge-notes-index' // 依最近使用排序的 key 清單（最新在後）
const NOTES_KEEP = 10                        // 只保留最近 10 筆，避免 localStorage 越積越多

// 寫入時更新索引並清掉超出上限的舊備忘
function touchIndex(key) {
    let index = []
    try { index = JSON.parse(localStorage.getItem(NOTES_INDEX_KEY) ?? '[]') } catch { index = [] }
    index = index.filter(k => k !== key)
    index.push(key)
    while (index.length > NOTES_KEEP) localStorage.removeItem(index.shift())
    localStorage.setItem(NOTES_INDEX_KEY, JSON.stringify(index))
    // 舊版沒有索引時留下的備忘：不在索引內的一律清掉
    for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i)
        if (k?.startsWith(NOTES_PREFIX) && !index.includes(k)) localStorage.removeItem(k)
    }
}

export function useLodgeNotes({ view, roomState }) {
    const showNotes = ref(false)
    const notes = ref('')
    const notesKey = computed(() => `${NOTES_PREFIX}${roomState.roomId}:${view.value?.gameNo ?? 0}`)
    watch(notesKey, (key) => {
        try { notes.value = localStorage.getItem(key) ?? '' } catch { notes.value = '' }
    }, { immediate: true })
    watch(notes, (val) => {
        try {
            localStorage.setItem(notesKey.value, val)
            touchIndex(notesKey.value)
        } catch { /* 無痕模式等情況略過 */ }
    })

    return { showNotes, notes }
}
