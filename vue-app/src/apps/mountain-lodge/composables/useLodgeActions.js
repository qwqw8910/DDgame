// 操作狀態：傳牌、投票、角色能力的選擇與送出
import { ref, computed, watch } from 'vue'
import { useSound } from './useSound.js'
import { LODGE_ROOM_ID } from '../data/constants.js'

export function useLodgeActions({
    view, phase, myId, myHand, isMyTurn, isLastPlayer, remaining, ABILITY_PHASE, abilityRole, targetName,
    keepCard, vote, revealAbility,
}) {
    const { play } = useSound()

    // ── 角色能力 ──────────────────────────────────────────────────────
    const abilityOpen = ref(false)
    watch(phase, () => { abilityOpen.value = false })
    const showAbilityPanel = computed(() => !!abilityRole.value && phase.value === ABILITY_PHASE[abilityRole.value]
        && (phase.value !== 'discussion' || abilityOpen.value))
    const accuseChoice = ref(null)
    watch(phase, () => { accuseChoice.value = null })
    function confirmAccuse() {
        if (!accuseChoice.value) return
        if (!confirm(`指定「${targetName(accuseChoice.value)}」後會立刻結算本局，確定嗎？`)) return
        revealAbility(accuseChoice.value)
    }
    function confirmButler() {
        if (confirm('公開身份後本局失去投票權，確定嗎？')) revealAbility()
    }

    // ── 傳牌互動 ──────────────────────────────────────────────────────
    const keepChoice = ref(null)
    const passChoice = ref(null)
    watch(() => `${view.value?.actorId}|${myHand.value.map(h => h.id).join()}`, () => {
        keepChoice.value = null
        passChoice.value = null
    })
    // 閱牌倒數未結束不能傳牌（伺服器也會擋）
    const passLocked = computed(() => isMyTurn.value && remaining.value > 0)
    const canConfirmPass = computed(() =>
        !!keepChoice.value && (isLastPlayer.value || !!passChoice.value))
    function confirmPass() {
        if (!canConfirmPass.value) return
        keepCard(keepChoice.value, isLastPlayer.value ? null : passChoice.value)
        keepChoice.value = null
        passChoice.value = null
    }

    // ── 投票互動 ──────────────────────────────────────────────────────
    const voteChoice = ref(null)
    watch(phase, () => { voteChoice.value = null })
    function confirmVote() {
        if (!voteChoice.value) return
        vote(voteChoice.value)
    }

    // ── 地點的互動狀態（傳牌 / 投票共用）──────────────────────────────
    function isSeatSelectable(id) {
        if (isMyTurn.value && keepChoice.value && !isLastPlayer.value) {
            return view.value.me.passTargets.includes(id)
        }
        return phase.value === 'voting' && !!view.value?.me && !view.value.me.myVote
            && !view.value.lostVoteIds.includes(myId.value)
    }
    function isSeatSelected(id) {
        if (phase.value === 'passing') return passChoice.value === id
        if (phase.value === 'voting') return (view.value?.me?.myVote ?? voteChoice.value) === id
        return false
    }
    function selectSeat(id) {
        if (phase.value === 'passing') passChoice.value = id
        else if (phase.value === 'voting') voteChoice.value = id
        play('select')
    }

    return {
        abilityOpen, showAbilityPanel, accuseChoice, confirmAccuse, confirmButler,
        keepChoice, passChoice, passLocked, canConfirmPass, confirmPass,
        voteChoice, confirmVote, isSeatSelectable, isSeatSelected, selectSeat,
    }
}
