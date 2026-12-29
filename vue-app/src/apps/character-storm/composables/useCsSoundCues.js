// 其他人的動作與倒數的音效（自己打字、送出的音效在 useCsInputs）
import { watch } from 'vue'

export function useCsSoundCues({ state, roomState, playersWithRoles }, { isHintPhase, activeTimer }, { playSfx }, { currentClash }) {
    // 揭曉時每翻開一組撞字
    watch(currentClash, (clash) => { if (clash) playSfx('pop') })

    // 其他提示者出牌
    watch(() => [...state.submittedPlayerIds], (ids, prev = []) => {
        if (!isHintPhase.value) return
        const added = ids.filter(id => !prev.includes(id))
        if (added.length && !added.includes(roomState.myPlayerId)) playSfx('pop')
    })

    // 等待室有人加入
    watch(() => playersWithRoles.value.length, (n, old) => {
        if (state.status === 'waiting' && old && n > old) playSfx('join')
    })

    // 丟火 / 丟蛋（伺服器會廣播回所有人，含發送者）
    let seenIds = new Set()
    watch(() => Object.values(state.reactions).flat().map(r => r.id).join(','), () => {
        const all = Object.values(state.reactions).flat()
        for (const r of all) {
            if (!seenIds.has(r.id)) playSfx(r.emoji === '🥚' ? 'egg' : r.emoji === '💯' ? 'score' : 'fire')
        }
        seenIds = new Set(all.map(r => r.id))
    })

    // 最後 10 秒滴答，最後 3 秒加心跳
    watch(activeTimer, (v, old) => {
        if (v === '' || v === old || v <= 0 || v > 10) return
        playSfx(v <= 3 ? 'tickUrgent' : 'tick')
    })
}
