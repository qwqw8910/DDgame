// 月夜村莊 — 房間頁的視圖衍生資料。state / roomState 是 reactive 物件，回傳值是 computed 與純函式。
import { computed } from 'vue'

export function useWwView({ state, roomState }) {
    const view = computed(() => state.view)
    const phase = computed(() => view.value?.phase ?? 'lobby')
    const me = computed(() => view.value?.me ?? null)
    const myId = computed(() => roomState.myPlayerId)
    const isNight = computed(() => phase.value === 'night' || phase.value === 'dealing')
    const iWon = computed(() => !!view.value?.result?.winnerIds.includes(myId.value))
    const mateIds = computed(() => me.value?.wolfMates ?? [])
    const votedIds = computed(() => view.value?.vote?.votedIds ?? [])

    const seatById = computed(() => Object.fromEntries((view.value?.seats ?? []).map(s => [s.id, s])))
    const seatLabel = id => {
        const s = seatById.value[id]
        return s ? `${s.seatNo} 號 ${s.nickname}` : '?'
    }
    const isSpeaker = id => (phase.value === 'speak' || phase.value === 'pk') && view.value?.speak?.currentId === id

    return { view, phase, me, myId, isNight, iWon, mateIds, votedIds, seatById, seatLabel, isSpeaker }
}
