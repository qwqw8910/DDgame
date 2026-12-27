// ================================================================
//  在房間裡改名：不用離開再進來，分數、房主、座位都留著（後端 server/room/rename.js）
//
//  房間頁呼叫一次 useRename(client)，RoomPlayerPanel 裡自己的名字旁就會出現「改名」。
//  useRoomEntry 已經接好；字數上限、什麼時候能改，用它的 nicknameMax、canRename 設定。
// ================================================================
import { computed, provide, reactive } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { saveNickname } from '@/shared/data/identity.js'

// 給 RoomPlayerPanel、RoomRenameForm 用的狀態
export const RENAME = Symbol('rename')

/**
 * @param {object} client  createGameClient().use().api（或展開它的遊戲 composable）
 * @param {object} [spec]
 * @param {number} [spec.maxLength]  暱稱最多幾個字，和入口頁一致
 * @param {() => boolean} [spec.canRename]  現在能不能改；要和後端的 hooks.canRename 一致
 */
export function useRename(client, { maxLength = 12, canRename = () => true } = {}) {
  const { roomState } = client
  const route = useRoute()
  const router = useRouter()

  /** 回傳失敗原因；空字串＝成功 */
  async function rename(input) {
    const nickname = input.trim()
    if (!nickname) return '請輸入暱稱'
    if (nickname === roomState.myNickname) return ''

    const { id } = route.query
    const error = await client.rename(nickname)
    if (error) return error

    saveNickname(nickname)
    // 進房時網址上的暱稱優先，不一起改的話，重新整理會帶著舊名字進來（等回覆時可能已經離開這間房）
    if (route.query.nickname && route.query.id === id) {
      await router.replace({ query: { ...route.query, nickname } })
    }
    return ''
  }

  provide(RENAME, reactive({
    available: computed(() => roomState.inRoom && !roomState.isSpectator && canRename()),
    connected: computed(() => roomState.connected),
    nickname: computed(() => roomState.myNickname),
    maxLength,
    rename,
  }))
}
