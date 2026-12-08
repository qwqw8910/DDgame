// 月夜村莊 — 盤面中央公告（天亮 / 放逐 / PK），含搗亂者的限時全場公告與音效
import { ref, computed, watch, onUnmounted } from 'vue'

export function useWwAnnounce({ view, phase, seatLabel, play }) {
    // 搗亂者的全場公告：顯示 4.5 秒（伺服器只在那位被指定者發言的那一輪保留公告）
    const prankNoticeShown = ref(false)
    let _prankNoticeTimer = null
    watch(() => view.value?.prankNotice?.at, (at) => {
        if (!at) { prankNoticeShown.value = false; return }
        prankNoticeShown.value = true
        play(view.value.prankNotice.verdict === 'happy' ? 'prank' : 'exile')
        clearTimeout(_prankNoticeTimer)
        _prankNoticeTimer = setTimeout(() => { prankNoticeShown.value = false }, 4500)
    })

    const announce = computed(() => {
        const v = view.value
        if (!v) return null
        if (prankNoticeShown.value && v.prankNotice) {
            return v.prankNotice.verdict === 'happy'
                ? { title: '😊 搗亂者很滿意', body: `${seatLabel(v.prankNotice.targetId)} 的發言` }
                : { title: '😈 搗亂者希望你死去', body: `${seatLabel(v.prankNotice.targetId)} 的發言` }
        }
        if (phase.value === 'dawn') {
            const d = v.dawn?.deaths ?? []
            return { title: d.length ? '昨夜出局' : '平安夜', body: d.map(x => seatLabel(x.id)).join('、') }
        }
        if (phase.value === 'exile' && v.lastVote) {
            if (v.lastVote.exiledId) return { title: '放逐', body: seatLabel(v.lastVote.exiledId) }
            return { title: '沒有人被放逐', body: v.lastVote.tie ? '平票，沒有決出結果' : '' }
        }
        if (phase.value === 'pk' && v.lastVote?.pkIds?.length) return { title: '平票 PK', body: v.lastVote.pkIds.map(seatLabel).join(' vs ') }
        return null
    })

    onUnmounted(() => clearTimeout(_prankNoticeTimer))

    return { announce }
}
