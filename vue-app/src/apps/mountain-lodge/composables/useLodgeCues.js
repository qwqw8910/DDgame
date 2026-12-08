// 音效／提示：只觀察牌局狀態並發聲、跳橫幅或 toast，不改變牌局
// 由 useLodgeRoom 統一決定建立順序；傳入的 ref 必須在呼叫前就宣告好（watch 的 getter 建立時就會執行）
import { ref, watch, onUnmounted } from 'vue'
import { useSound } from './useSound.js'

export function useLodgeCues({
    roomState, view, phase, result, myHand, boardSlots, isMyTurn, remaining, iWon, canActNow,
    revealEvent, showToast,
}) {
    const { play, setLoop, stopAll, haptic } = useSound()
    // 收到新牌（開局 / 輪到我傳牌）
    watch(() => myHand.value.map(h => h.id).join(), (ids, old) => { if (ids && ids !== old) play('flip') })
    // 結算：盤面上的牌依序翻開，每張一聲，最後奏勝負音
    const REVEAL_STEP = 0.18
    const revealDelayOf = i => i * REVEAL_STEP
    watch(result, (r, old) => {
        if (!r || old) return
        const n = boardSlots.value.length + 1
        for (let i = 0; i < n; i++) play('reveal', revealDelayOf(i))
        if (!roomState.isSpectator) play(iWon.value ? 'win' : 'lose', revealDelayOf(n) + 0.2)
        else play('bell', revealDelayOf(n) + 0.2)
    })
    // 輪到我傳牌：提示音 + 手機震動
    watch(isMyTurn, (on) => { if (on) { play('myTurn'); haptic([60, 40, 60]) } })
    // 閱牌倒數最後 3 秒：嗶聲
    watch(() => (isMyTurn.value && remaining.value > 0 ? Math.ceil(remaining.value) : 0),
        (s, old) => { if (s && s <= 3 && s !== old) play('beep') })
    // 投票倒數最後 10 秒：每秒嗶一聲
    watch(() => (phase.value === 'voting' && remaining.value > 0 ? Math.ceil(remaining.value) : 0),
        (s, old) => { if (s && s <= 10 && s !== old) play('beep') })
    // 我投下一票
    watch(() => view.value?.me?.myVote ?? null, (v, old) => { if (v && !old) play('vote') })

    // 階段切換橫幅（開局由眼皮轉場負責；結算有自己的橫幅）
    const PHASE_BANNERS = {
        discussion: { icon: '🗣️', text: '討論開始', sub: '找出誰在說謊' },
        voting:     { icon: '🗳️', text: '投票', sub: '把嫌疑人送進鍋爐室' },
        reveal:     { icon: '🔦', text: '公開身份', sub: '有能力的角色現在可以發動' },
    }
    const phaseBanner = ref({ key: 0, icon: '', text: '', sub: '' })
    watch(phase, (p, old) => {
        const b = PHASE_BANNERS[p]
        if (!b || !old || old === p) return
        phaseBanner.value = { key: phaseBanner.value.key + 1, ...b }
        play('bell')
    })
    // 有人傳牌（公開紀錄新增一筆）
    watch(() => view.value?.publicLog?.length ?? 0, (n, old) => { if (n > old) play('pass') })
    // 討論最後 30 秒：老鐘滴答
    watch(() => phase.value === 'discussion' && remaining.value > 0 && remaining.value <= 30,
        (on) => setLoop('tick', on))

    // 有人公開身份（彈窗出現）：緊張重音
    watch(revealEvent, (ev, old) => { if (ev && ev !== old) play('sting') })
    watch(canActNow, (on) => {
        if (on) { showToast('⚡ 你可以發動能力！要不要公開身份？', 'info', 5000); play('pass') }
    })

    onUnmounted(stopAll)

    return { revealDelayOf, phaseBanner }
}
