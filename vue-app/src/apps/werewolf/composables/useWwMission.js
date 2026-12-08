// 月夜村莊 — 任務卡開關（含自動收起）與搗亂者表態狀態
// 回傳 ref / computed；actionCardEl 要綁到房間頁的操作卡片上。
import { ref, computed, watch, nextTick } from 'vue'

export function useWwMission({ view, phase, me, myId, mateIds, seatLabel, isSpeaker, inPrelude, confirmRole }) {
    const prankTargetSpeaking = computed(() => !!me.value?.prank && isSpeaker(me.value.prank.targetId))
    const canVerdict = computed(() => prankTargetSpeaking.value && !!me.value?.alive && !me.value.prank.verdictDone)
    const prankHint = computed(() => {
        const p = me.value?.prank
        if (!p) return ''
        if (!me.value.alive) return '你已出局，任務失效，不能再表態。'
        if (!prankTargetSpeaking.value) return '等他發言時，聽他有沒有自然說出來，再表態；全場會看到公告。'
        return p.verdictDone ? '這一輪已經表態了。' : '他正在發言：滿意或不滿意？按下去全場會看到公告。'
    })

    const showMission = ref(false)
    const mateNames = computed(() => mateIds.value.map(seatLabel).join('、'))
    // 發牌階段且尚未確認才有確認鈕；搗亂者還要回操作區寫台詞，所以只有「蓋起來」
    const missionConfirmLabel = computed(() => (
        phase.value === 'dealing' && me.value && !me.value.confirmed && me.value.role !== 'prankster' ? '我看懂了' : ''
    ))
    function confirmFromMission() {
        confirmRole()
        showMission.value = false
    }
    // 換階段、輪到我行動或發言時自動收起，避免任務卡擋住操作
    watch(() => [
        view.value?.gameNo, phase.value, view.value?.round, me.value?.prompt?.step, view.value?.vote?.round,
        isSpeaker(myId.value), view.value?.actorId === myId.value,
    ].join('|'), () => { showMission.value = false })
    // 夜晚真的輪到我可以行動（入夜緩衝結束後）
    const actingNow = computed(() => phase.value === 'night' && !inPrelude.value && !!me.value?.alive && !!me.value.prompt && !me.value.prompt.done)
    const actionCardEl = ref(null)
    watch(actingNow, (v) => {
        if (!v) return
        showMission.value = false
        // 手機版操作區很矮：把行動面板捲到看得到的位置
        nextTick(() => actionCardEl.value?.scrollIntoView({ block: 'start' }))
    })
    // 搗亂者：指定對象開始發言、可以表態時收起
    watch(() => canVerdict.value, (v) => { if (v) showMission.value = false })

    return { showMission, mateNames, missionConfirmLabel, confirmFromMission, actingNow, actionCardEl, prankTargetSpeaking, canVerdict, prankHint }
}
