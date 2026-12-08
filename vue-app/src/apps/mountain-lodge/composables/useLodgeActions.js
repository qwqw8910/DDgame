// 操作狀態：傳牌、投票、角色能力的選擇與送出
//   - pending：送出後到伺服器推回新視圖（或回報錯誤）之間，所有送出按鈕停用，避免連點重送
//   - 確認對話框一律走共用的 useConfirm（不使用原生 confirm）
import { ref, computed, watch, onUnmounted } from 'vue'
import { useSound } from './useSound.js'
import { ABILITY_PHASE } from '../data/constants.js'

const PENDING_TIMEOUT_MS = 5000 // 保底：伺服器沒回應也不要永遠卡住

export function useLodgeActions({
    state, view, phase, myId, myHand, isMyTurn, isLastPlayer, remaining, abilityRole, targetName, detectiveTargets,
    keepCard, vote, revealAbility, confirm,
}) {
    const { play } = useSound()

    // ── 送出中狀態 ────────────────────────────────────────────────────
    const pending = ref(false)
    let _pendingTimer = null
    function release() {
        pending.value = false
        clearTimeout(_pendingTimer)
    }
    // 包住任何會送出事件的操作：送出中就忽略重複點擊
    function guard(fn) {
        if (pending.value) return
        pending.value = true
        clearTimeout(_pendingTimer)
        _pendingTimer = setTimeout(release, PENDING_TIMEOUT_MS)
        fn()
    }
    watch(() => state.view, release)                                  // 收到新視圖
    watch(() => state.error, (m) => { if (m) release() }, { flush: 'sync' }) // 或錯誤（頁面會立刻清掉 error，所以要同步觀察）
    onUnmounted(() => clearTimeout(_pendingTimer))

    // ── 角色能力 ──────────────────────────────────────────────────────
    const abilityOpen = ref(false)
    watch(phase, () => { abilityOpen.value = false })
    const showAbilityPanel = computed(() => !!abilityRole.value && phase.value === ABILITY_PHASE[abilityRole.value]
        && (phase.value !== 'discussion' || abilityOpen.value))
    const accuseChoice = ref(null)
    watch(phase, () => { accuseChoice.value = null })
    async function confirmAccuse() {
        const target = accuseChoice.value
        if (!target) return
        const ok = await confirm({
            title: '確定指定嗎？',
            message: `指定「${targetName(target)}」後會立刻結算本局，無法反悔。`,
            confirmText: '公開身份並指定',
            danger: true,
        })
        if (ok && phase.value === 'discussion') guard(() => revealAbility(target))
    }
    async function confirmButler() {
        const ok = await confirm({
            title: '公開管家身份？',
            message: '公開身份後可查看離場角色，但本局失去投票權。',
            confirmText: '公開身份',
            danger: true,
        })
        if (ok && phase.value === 'discussion') guard(() => revealAbility())
    }
    // 律師 / 富商：沒有確認對話框（不可逆但無風險），仍要防連點
    function confirmReveal() { guard(() => revealAbility()) }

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
        const keep = keepChoice.value
        const to = isLastPlayer.value ? null : passChoice.value
        guard(() => keepCard(keep, to))
        keepChoice.value = null
        passChoice.value = null
    }

    // ── 投票互動（全員投完前可改票）──────────────────────────────────
    const voteChoice = ref(null)
    watch(phase, () => { voteChoice.value = null })
    const canVote = computed(() => phase.value === 'voting' && !!view.value?.me
        && !view.value.lostVoteIds.includes(myId.value))
    function confirmVote() {
        if (!voteChoice.value || voteChoice.value === view.value?.me?.myVote) return
        const target = voteChoice.value
        guard(() => vote(target))
    }

    // ── 地點的互動狀態（傳牌 / 投票 / 偵探指定共用）──────────────────
    const detectiveBoardPick = computed(() => abilityRole.value === 'detective' && showAbilityPanel.value
        && phase.value === 'discussion' && !!view.value?.me?.canReveal)
    function isSeatSelectable(id) {
        if (isMyTurn.value && keepChoice.value && !isLastPlayer.value) {
            return view.value.me.passTargets.includes(id)
        }
        if (detectiveBoardPick.value) return detectiveTargets.value.includes(id)
        return canVote.value
    }
    function isSeatSelected(id) {
        if (phase.value === 'passing') return passChoice.value === id
        if (phase.value === 'discussion') return detectiveBoardPick.value && accuseChoice.value === id
        if (phase.value === 'voting') return (voteChoice.value ?? view.value?.me?.myVote) === id
        return false
    }
    function selectSeat(id) {
        if (phase.value === 'passing') passChoice.value = id
        else if (phase.value === 'discussion') { if (detectiveBoardPick.value) accuseChoice.value = id }
        else if (phase.value === 'voting') voteChoice.value = id
        play('select')
    }

    return {
        pending, guard,
        abilityOpen, showAbilityPanel, accuseChoice, confirmAccuse, confirmButler, confirmReveal,
        keepChoice, passChoice, passLocked, canConfirmPass, confirmPass,
        voteChoice, canVote, confirmVote, isSeatSelectable, isSeatSelected, selectSeat,
    }
}
