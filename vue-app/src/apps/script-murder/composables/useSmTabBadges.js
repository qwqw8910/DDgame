// 劇本殺 — 分頁上的提醒標記
//   action：現在要你動手（輪到你發言、要投票、搜證點還沒用完而且還有東西可查）→ 亮紅點
//   count ：有新東西還沒看過（新拿到／新公布的線索）→ 顯示數字
//   dot   ：有新內容（新一幕的必說解鎖）→ 小點
// 「看過」＝那個分頁正在畫面上（手機是目前分頁；電腦版三欄同時看得到劇情和手冊）。
// 剛進房、重新整理時把當下已有的內容都當成看過，不會一進來就滿屏標記。
import { computed, reactive, watch } from 'vue'
import { hasSearchLeft } from '../data/search.js'

/**
 * @param {import('vue').Ref<object|null>} view  sm:state 視圖
 * @param {import('vue').Ref<string[]>} visibleTabs  目前畫面上看得到的分頁 id
 * @param {import('vue').Ref<string>} myId
 */
export function useSmTabBadges(view, visibleTabs, myId) {
    const seen = reactive({ gameNo: null, clues: new Set(), acts: new Set() })

    const clueIds = computed(() => (view.value?.clues ?? []).filter(c => c.text).map(c => c.id))
    const mustActs = computed(() => Object.keys(view.value?.me?.book?.mustSay ?? {}))

    function markSeen() {
        const vis = visibleTabs.value
        if (vis.includes('clues')) for (const id of clueIds.value) seen.clues.add(id)
        // 搜證分頁翻到的卡、劇情裡公布的道具，當下就看到了，不用再提醒去線索分頁
        const clues = view.value?.clues ?? []
        if (vis.includes('search')) for (const c of clues) if (c.text && c.owner && c.owner === myId.value) seen.clues.add(c.id)
        if (vis.includes('story')) for (const c of clues) if (c.text && c.public) seen.clues.add(c.id)
        if (vis.includes('book')) for (const a of mustActs.value) seen.acts.add(a)
        // 劇情分頁也會列出「這一幕必說」，看到了就不用再提醒去手冊
        else if (vis.includes('story') && view.value?.phase === 'act') seen.acts.add(String(view.value.actIndex))
    }

    watch([() => view.value?.gameNo, clueIds, mustActs, visibleTabs], () => {
        const g = view.value?.gameNo ?? null
        if (g !== seen.gameNo) {
            // 新的一局（或剛進房）：當下有的都算看過
            seen.gameNo = g
            seen.clues = new Set(clueIds.value)
            seen.acts = new Set(mustActs.value)
            return
        }
        markSeen()
    }, { immediate: true })

    return computed(() => {
        const v = view.value
        const out = {}
        if (!v || !['reading', 'act', 'vote'].includes(v.phase)) return out
        const me = v.me
        const item = v.brief?.items?.[v.brief.idx]
        const myTurn = item?.kind === 'speak' && item.playerId === myId.value
        const mustVote = !!me && ((v.phase === 'act' && v.step === 'poll' && !me.poll) || (v.phase === 'vote' && !me.vote))
        if (myTurn || mustVote) out.story = { kind: 'action', label: myTurn ? '輪到你發言' : '要投票' }
        if (me && v.phase === 'act' && v.step === 'search' && me.points > 0 && hasSearchLeft(v, myId.value)) out.search = { kind: 'action', label: `搜證中，剩 ${me.points} 點` }
        const newClues = clueIds.value.filter(id => !seen.clues.has(id)).length
        if (newClues) out.clues = { kind: 'count', count: newClues, label: `${newClues} 張新線索` }
        if (mustActs.value.some(a => !seen.acts.has(a))) out.book = { kind: 'dot', label: '必說更新了' }
        return out
    })
}
