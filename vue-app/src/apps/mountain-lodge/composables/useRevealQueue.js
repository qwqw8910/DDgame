// 能力公開彈窗佇列（全員由 view.reveals 的新增偵測；重連 / 中途進入不補播）
import { ref, computed, watch } from 'vue'
import { REVEAL_EVENTS } from '../data/constants.js'

export function useRevealQueue({ view, nameOf, targetName }) {
    const seenReveals = new Set()
    const revealQueue = ref([])
    let revealsSeeded = false
    watch(() => view.value?.reveals ?? [], (list) => {
        if (!view.value) return
        if (!list.length) { seenReveals.clear(); revealsSeeded = true; return }
        for (const r of list) {
            if (seenReveals.has(r.playerId)) continue
            seenReveals.add(r.playerId)
            if (!revealsSeeded) continue
            const make = REVEAL_EVENTS[r.kind]
            const target = !r.targetId ? '' : r.kind === 'detective' ? targetName(r.targetId) : nameOf(r.targetId)
            if (make) revealQueue.value.push({ kind: r.kind, ...make(nameOf(r.playerId), target) })
        }
        revealsSeeded = true
    }, { immediate: true, deep: true })
    const revealEvent = computed(() => revealQueue.value[0] ?? null)
    function nextReveal() { revealQueue.value.shift() }

    return { revealEvent, nextReveal }
}
