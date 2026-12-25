// 劇本殺 — 手機進度卡的提示要不要攤開：每種步驟第一次遇到時攤開，看過一輪之後預設收起來
// 記在 sessionStorage，重新整理不會又全部攤開；按一下標題隨時可以打開
import { computed, ref, watch } from 'vue'
import { stepLabel } from '../data/view.js'

const KEY = 'sm-hints-seen'

function load() {
    try { return new Set(JSON.parse(sessionStorage.getItem(KEY)) ?? []) } catch { return new Set() }
}

/** @param {() => object} getView */
export function useSmHint(getView) {
    const seen = load()
    function markSeen(kind) {
        seen.add(kind)
        try { sessionStorage.setItem(KEY, JSON.stringify([...seen])) } catch { /* 存不了就下次再攤開 */ }
    }

    // 步驟種類：自我介紹、劇情與必說、搜證…；讀手冊和最終指認用階段名稱
    const kind = computed(() => (getView().phase === 'act' ? stepLabel(getView()) : getView().phase))
    const open = ref(!seen.has(kind.value))
    // 換幕也算換步驟；兩個來源分開寫，伺服器單純推送更新時才不會觸發
    watch([() => `${getView().gameNo}|${getView().actIndex}`, kind], ([, now], [, before]) => {
        markSeen(before)
        open.value = !seen.has(now)
    })
    function toggle() {
        open.value = !open.value
        if (!open.value) markSeen(kind.value)
    }
    return { open, toggle }
}
