// 劇本殺 — 房主按下去就回不來的操作：先問一次再送出
import { useConfirm } from '@/shared/composables/useConfirm.js'

/**
 * @param {object} game  useScriptMurder()
 * @param {import('vue').Ref<object|null>} view
 */
export function useSmHostActions(game, view) {
    const confirm = useConfirm()

    // 下一步。結束最終指認會直接公布真相，其他步驟不用問
    async function goNext() {
        if (view.value?.phase === 'vote') {
            const { voters = 0, total = 0 } = view.value.vote ?? {}
            const ok = await confirm({
                title: '要結束投票嗎？', confirmText: '結束投票', danger: true,
                message: `還有 ${total - voters} 人沒投。結束後直接公布真相，不能再投。`,
            })
            if (!ok || view.value?.phase !== 'vote') return // 等回答時可能已經投完或時間到
        }
        game.next()
    }

    async function confirmAbort() {
        if (await confirm({ title: '要中止這一局嗎？', message: '所有人會回到大廳。', confirmText: '中止', danger: true })) game.restart()
    }

    return { goNext, confirmAbort }
}
