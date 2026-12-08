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

    return { statusLabel, statusHint, nightStepText, dawnText }
}
