// 劇本殺 — 房主按下去就回不來的操作：先問一次再送出
import { useConfirm } from '@/shared/composables/useConfirm.js'
import { isLastDiscuss } from '../data/view.js'

/**
 * @param {object} game  useScriptMurder()
 * @param {import('vue').Ref<object|null>} view
 */
export function useSmHostActions(game, view) {
    const confirm = useConfirm()

    // 下一步。結束最後討論、結束最終指認都回不來，先問一次；其他步驟不用問
    async function goNext() {
        if (isLastDiscuss(view.value)) {
            const ok = await confirm({
                title: '要開始指認嗎？', confirmText: '開始指認',
                message: '這是最後一次討論，開始後就不能再回來討論。',
            })
            if (!ok || !isLastDiscuss(view.value)) return // 等回答時可能時間已經到了
        }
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
