// 月夜村莊 — 我的角色外觀（動物 × 顏色）：存在這台裝置，加入房間時與之後變更時送給伺服器。
// 伺服器是權威：兩人撞同一組時後到的人會被換顏色，這裡會把伺服器給的結果存回本機。
import { ref, watch, computed } from 'vue'
import { ANIMALS, COLORS, loadSavedLook, saveLook, isLook } from '../data/looks.js'

export function useWwLook({ view, phase, myId, roomState, sendLook }) {
    const saved = ref(loadSavedLook())
    const serverLook = computed(() => (myId.value ? view.value?.looks?.[myId.value] ?? null : null))
    const canEdit = computed(() => phase.value === 'lobby' && !!myId.value && !roomState.isSpectator)
    // 畫面上顯示的選擇：伺服器上的為準，還沒同步前用本機的
    const current = computed(() => serverLook.value ?? saved.value)

    function choose(look) {
        if (!canEdit.value || !isLook(look)) return
        saved.value = { animal: look.animal, color: look.color }
        saveLook(saved.value)
        sendLook(look)
    }

    // 隨機挑一組沒人用的
    function randomLook() {
        const taken = new Set(Object.entries(view.value?.looks ?? {}).filter(([id]) => id !== myId.value).map(([, l]) => `${l.animal}|${l.color}`))
        const pool = ANIMALS.flatMap(a => COLORS.map(c => ({ animal: a.id, color: c.id }))).filter(l => !taken.has(`${l.animal}|${l.color}`))
        return pool[Math.floor(Math.random() * pool.length)] ?? { animal: 'fox', color: 'amber' }
    }

    // 進大廳（或重連、伺服器重啟後房間被清空）而伺服器上沒有我的外觀 → 送出本機存的；第一次來就隨機給一隻
    watch([canEdit, () => view.value?.gameNo, serverLook], () => {
        if (!canEdit.value || !view.value) return
        if (serverLook.value) {
            const s = saved.value
            if (!s || s.animal !== serverLook.value.animal || s.color !== serverLook.value.color) {
                saved.value = { ...serverLook.value }; saveLook(saved.value)
            }
            return
        }
        const l = saved.value ?? randomLook()
        saved.value = l; saveLook(l)
        sendLook(l)
    }, { immediate: true })

    return { current, choose, canEdit }
}
