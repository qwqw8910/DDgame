// 劇本殺 — 房間頁什麼時候出聲（音色在 data/sounds.js；翻卡、開票的聲音由各元件自己播）
//   環境音：遊戲進行中播劇本指定的 ambient；大廳、真相時停掉
//   時鐘滴答：討論剩最後 1 分鐘時每秒一聲
//   輪到我發言、開始投票：提示音＋手機震動
import { computed, watch, onUnmounted } from 'vue'
import { useSmSound } from './useSmSound.js'
import { isPlaying, isMyTurn, isVoting } from '../data/view.js'

const LAST_SECONDS = 60

export function useSmRoomSound({ view, now, myId }) {
    const sound = useSmSound()

    watch(() => (isPlaying(view.value?.phase) ? view.value.script?.ambient ?? null : null), kind => sound.setAmbient(kind), { immediate: true })

    let lastTick = null
    watch(now, () => {
        const v = view.value
        if (!v || v.phase !== 'act' || v.step !== 'discuss' || !v.endsAt) { lastTick = null; return }
        const left = Math.ceil((v.endsAt - now.value) / 1000)
        if (left > LAST_SECONDS || left <= 0 || left === lastTick) return
        lastTick = left
        sound.play('tick', { tock: left % 2 === 1 })
    })

    // 換到我要動作的那一下才響（輪到我發言、開始投票）；剛拿到第一份視圖（進房、重新整理）不算
    const myTurnKey = computed(() => {
        const v = view.value
        if (isMyTurn(v, myId.value)) return `${v.gameNo}|${v.actIndex}|${v.brief.idx}`
        return isVoting(v) && v.me ? `${v.gameNo}|${v.actIndex}|${v.phase}|vote` : ''
    })
    watch([myTurnKey, () => !!view.value], ([k], [, hadView]) => {
        if (!k || !hadView) return
        sound.play('turn')
        try { navigator.vibrate?.([80, 60, 80]) } catch { /* 不支援就算了 */ }
    })

    onUnmounted(() => sound.stopAll())
}
