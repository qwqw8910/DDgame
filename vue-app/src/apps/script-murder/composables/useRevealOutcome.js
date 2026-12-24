// 劇本殺 — 揭曉後的勝負文字（兇手頁與結算頁共用）
import { computed, toValue } from 'vue'
import { findRole, roleName } from '../data/view.js'

/** @param {import('vue').MaybeRefOrGetter<object>} source  reveal 階段的視圖 */
export function useRevealOutcome(source) {
    const view = computed(() => toValue(source))
    const res = computed(() => view.value.reveal)
    const killer = computed(() => findRole(view.value, res.value.killerRoleId))
    const headline = computed(() => (res.value.winner === 'good' ? '好人獲勝' : '兇手獲勝'))
    const detail = computed(() => {
        const k = killer.value?.name ?? ''
        if (res.value.winner === 'good') return `大家指認了 ${k}，他就是兇手。`
        if (res.value.tie) return `最高票平手，兇手 ${k} 逃過一劫。`
        if (!res.value.accused) return `沒有人被指認，兇手 ${k} 逃過一劫。`
        return `大家指認了 ${roleName(view.value, res.value.accused)}，但真正的兇手是 ${k}。`
    })
    const myOutcome = computed(() => {
        const me = view.value.me
        if (!me) return null
        const iAmKiller = res.value.killerRoleId === me.roleId
        const win = (res.value.winner === 'killer') === iAmKiller
        if (iAmKiller) return { win, text: win ? '原來就是你，而且你逃過了！' : '原來就是你……被大家抓到了。' }
        return { win, text: win ? '你贏了' : '你輸了' }
    })

    return { res, killer, headline, detail, myOutcome }
}
