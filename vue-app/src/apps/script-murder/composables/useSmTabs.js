// 劇本殺 — 房間頁的分頁：手機四個分頁、電腦版中欄只切搜證／線索；換步驟時自動切到該看的那一頁
import { ref, computed, watch } from 'vue'
import { useSmStepChange } from './useSmStepChange.js'
import { useSmTabBadges } from './useSmTabBadges.js'

export const TABS = [
    { id: 'story', label: '劇情' },
    { id: 'book', label: '手冊' },
    { id: 'search', label: '搜證' },
    { id: 'clues', label: '線索' },
]
const isMid = id => id === 'search' || id === 'clues'
export const MID_TABS = TABS.filter(t => isMid(t.id))

// 這個步驟該看哪一頁；不用切就回傳 null
function tabFor(v) {
    if (v.phase === 'reading') return 'book'
    if (v.phase === 'vote') return 'story'
    if (v.phase !== 'act') return null
    if (v.step === 'brief' || v.step === 'poll') return 'story'
    if (v.step === 'search' && v.me) return 'search'
    // 討論時要看著線索說話；序幕還沒有線索就不切
    if (v.step === 'discuss' && v.me && v.clues?.some(c => c.text)) return 'clues'
    return null
}

/**
 * @param {import('vue').Ref<object|null>} view
 * @param {import('vue').Ref<string>} myId
 * @param {import('vue').Ref<boolean>} desktop  正在用電腦版三欄
 */
export function useSmTabs(view, myId, desktop) {
    const tab = ref('story')
    const midTab = ref('search')
    watch(tab, (t) => { if (isMid(t)) midTab.value = t })
    useSmStepChange(view, (v) => { tab.value = tabFor(v) ?? tab.value })

    // 提醒標記：手機看得到目前分頁；電腦版劇情、手冊兩欄一直在畫面上，中欄看目前分頁
    const visibleTabs = computed(() => (desktop.value ? ['story', 'book', midTab.value] : [tab.value]))
    const badges = useSmTabBadges(view, visibleTabs, myId)
    return { tab, midTab, badges }
}
