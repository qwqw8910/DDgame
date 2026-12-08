// 月夜村莊 — 座位互動：選取目標、女巫下毒模式、快速陣營標記
// 回傳 ref / computed；tags 是 reactive 物件。
import { ref, computed, watch } from 'vue'
import { useWwTags } from './useWwTags.js'

export function useWwSeatPick({ roomState, view, phase, me, myId, seatById, inPrelude, nightAct, play }) {
    const picked = ref(null)
    const prankText = ref('')
    const witchPoisonMode = ref(false)
    const focusId = ref(null)
    const chosenId = computed(() => {
        // 狼人：以自己的提名為準；投票：已送出的票優先
        if (me.value?.prompt?.step === 'wolves') return me.value.wolfMarks?.[myId.value] ?? null
        return picked.value
    })

    const canVote = computed(() => phase.value === 'vote' && !!me.value?.alive && view.value.vote.voterIds.includes(myId.value))

    // 目前能在盤面上點選的目標：{ ok(id) } 或 null
    const pick = computed(() => {
        const m = me.value
        if (!m || !m.alive || inPrelude.value) return null
        const alive = id => !!seatById.value[id]?.alive
        if (phase.value === 'night' && m.prompt && !m.prompt.done) {
            const step = m.prompt.step
            if (step === 'guard') return { ok: id => alive(id) && id !== m.prompt.forbiddenId }
            if (step === 'wolves') return { ok: alive }
            if (step === 'seer') return { ok: id => alive(id) && id !== myId.value }
            if (step === 'witch' && witchPoisonMode.value) return { ok: id => alive(id) && id !== myId.value }
        }
        if (phase.value === 'dealing' && m.role === 'prankster' && !m.confirmed) {
            return { ok: id => id !== myId.value && !seatById.value[id]?.left }
        }
        if (canVote.value) {
            const c = view.value.vote.candidates
            return { ok: id => alive(id) && id !== myId.value && (!c || c.includes(id)) }
        }
        if (phase.value === 'hunter' && view.value.actorId === myId.value) {
            return { ok: id => alive(id) && id !== myId.value }
        }
        return null
    })

    function onSeatClick(s) {
        if (s.id !== myId.value) focusId.value = s.id // 同時打開這個座位的標記列
        if (!pick.value?.ok(s.id)) return
        if (me.value.prompt?.step === 'wolves') {
            // 狼人：點即提名，再點同一個取消
            nightAct({ target: me.value.wolfMarks?.[myId.value] === s.id ? null : s.id })
            return
        }
        picked.value = picked.value === s.id ? null : s.id
        play('select')
    }

    // ── 快速陣營標記（只存本機）──────────────────────────────────────
    const focusSeat = computed(() => (focusId.value ? seatById.value[focusId.value] ?? null : null))
    const { tags, toggle: toggleTag } = useWwTags(() => roomState.roomId, () => view.value?.gameNo ?? 0)
    watch(() => view.value?.gameNo, () => { focusId.value = null })
    watch(phase, (p) => { if (p === 'lobby') focusId.value = null })

    function togglePoison() {
        witchPoisonMode.value = !witchPoisonMode.value
        picked.value = null
    }

    // 換階段 / 換夜晚步驟 → 清掉選取
    watch(() => [phase.value, view.value?.round, me.value?.prompt?.step, view.value?.vote?.round, view.value?.speak?.kind].join('|'), () => {
        picked.value = null
        witchPoisonMode.value = false
    })

    return { picked, prankText, witchPoisonMode, chosenId, canVote, pick, onSeatClick, togglePoison, focusId, focusSeat, tags, toggleTag }
}
