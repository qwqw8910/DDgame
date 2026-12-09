// 月夜村莊 — 狀態列、夜晚回合與天亮的說明文字
import { computed } from 'vue'
import { PHASE_LABELS, NIGHT_STEPS, REASON_LABELS } from '../data/constants.js'

export function useWwStatusText({ view, phase, me, isNight, inPrelude, votedIds, seatLabel }) {
    const statusLabel = computed(() => {
        if (phase.value === 'finished') return '遊戲結束'
        if (phase.value === 'dealing') return '發牌'
        if (phase.value === 'night' && nightStep.value) return `第 ${view.value.round} 夜・${nightStep.value.name}回合`
        return `第 ${view.value.round} ${isNight.value ? '夜' : '天'}・${PHASE_LABELS[phase.value]}`
    })
    // 目前的夜晚回合（入夜緩衝期間還沒開始）
    const nightStep = computed(() => (phase.value === 'night' && !inPrelude.value ? NIGHT_STEPS[view.value.night?.step] ?? null : null))
    const nightStepText = computed(() => {
        const s = nightStep.value
        if (!s) return '即將入夜，回合會照上面的順序進行。'
        const prompt = me.value?.alive ? me.value.prompt : null
        const tail = prompt ? (prompt.done ? '你已完成行動，請等待。' : '輪到你了！') : me.value?.alive ? '你現在不用操作，請等待。' : ''
        return `現在是${s.name}回合：${s.doing}。${tail}`
    })
    const statusHint = computed(() => {
        const v = view.value
        switch (phase.value) {
            case 'dealing': return '看完身份後按「我知道了」'
            case 'night': return inPrelude.value ? '請準備關閉麥克風' : `${nightStep.value?.doing ?? ''}・請關麥`
            case 'dawn': return '公布昨夜出局的人'
            case 'lastwords': return `${seatLabel(v.actorId)} 留遺言`
            case 'hunter': return `${seatLabel(v.actorId)} 決定要不要開槍`
            case 'speak': case 'pk': return `${seatLabel(v.speak.currentId)} 發言中`
            case 'vote': return `已投 ${votedIds.value.length} / ${v.vote.voterIds.length}`
            case 'exile': return v.lastVote?.exiledId ? `${seatLabel(v.lastVote.exiledId)} 被放逐` : '沒有人被放逐'
            case 'finished': return REASON_LABELS[v.result?.reason] ?? ''
            default: return ''
        }
    })
    const dawnText = computed(() => {
        const d = view.value?.dawn?.deaths ?? []
        return d.length ? `昨夜出局：${d.map(x => seatLabel(x.id)).join('、')}` : '昨夜是平安夜，沒有人出局。'
    })

    // 主持人台詞：全員看到同一句（不含角色、死者號碼等私密資訊；女巫那句不報死者，避免洩漏）
    const NARRATION = {
        guard: '守衛請睜眼，今晚你要守護誰？請給手勢。確認嗎？守衛請閉眼。',
        wolves: '狼人請睜眼，請彼此確認同伴。今晚你們要襲擊誰？請統一意見並給手勢。確認嗎？狼人請閉眼。',
        witch: '女巫請睜眼。昨晚有人倒下了，你有一瓶解藥，你要救嗎？你有一瓶毒藥，今晚你要毒誰嗎？確認嗎？女巫請閉眼。',
        seer: '預言家請睜眼，今晚你要查驗誰？請給手勢。確認嗎？預言家請閉眼。',
    }
    const narration = computed(() => {
        switch (phase.value) {
            case 'dealing': return '各位玩家請看底牌，確認自己的身分。準備好了嗎？天黑請閉眼。'
            case 'night': return nightStep.value ? NARRATION[view.value.night?.step] ?? '' : '天黑請閉眼。'
            case 'dawn': return `天亮了，請大家睜眼。${view.value?.dawn?.deaths?.length ? dawnText.value : '昨晚是平安夜，沒有人死亡。'}`
            default: return ''
        }
    })

    return { statusLabel, statusHint, nightStepText, dawnText, narration }
}
