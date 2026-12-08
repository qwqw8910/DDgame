// 私人備忘（只存在這個瀏覽器）
import { ref, computed, watch } from 'vue'

export function useLodgeNotes({ view, roomState }) {
    const showNotes = ref(false)
    const notes = ref('')
    const notesKey = computed(() => `lodge-notes:${roomState.roomId}:${view.value?.gameNo ?? 0}`)
    watch(notesKey, (key) => {
        try { notes.value = localStorage.getItem(key) ?? '' } catch { notes.value = '' }
    }, { immediate: true })
    watch(notes, (val) => {
        try { localStorage.setItem(notesKey.value, val) } catch { /* 無痕模式等情況略過 */ }
    })

    return { showNotes, notes }
}
