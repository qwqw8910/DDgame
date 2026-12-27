// ================================================================
//  多人房間頁的共用流程：從網址進房、補暱稱、改名、toast、邀請朋友、換個遊戲、離開
//
//    const game = useMyGame()              // createGameClient 做出來的用戶端
//    const entry = useRoomEntry(game, { lobbyRoute: 'my-game', roomRoute: 'my-game-room' })
//
//  模板搭配 RoomNicknameGate（needNickname）、RoomBlocked（blocked）、AppToast（toast）、InviteDialog（invite）。
//  網址參數：id 房號、nickname 暱稱、create=1 建立新房（進房後立刻從網址拿掉，重新整理不會重建）。
// ================================================================
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getSavedNickname, saveNickname } from '@/shared/data/identity.js'
import { useToast } from '@/shared/composables/useToast.js'
import { openInvite } from '@/shared/composables/useInvite.js'
import { useSwitchGame } from '@/shared/composables/useSwitchGame.js'
import { useRename } from '@/shared/composables/useRename.js'

/**
 * @param {object} client  createGameClient().use().api（或展開它的遊戲 composable）
 * @param {object} spec
 * @param {string} spec.lobbyRoute  入口頁的路由名稱
 * @param {string} spec.roomRoute   房間頁的路由名稱
 * @param {() => boolean|Promise<boolean>} [spec.confirmLeave]  離開前確認，回傳 false 就留下
 * @param {boolean} [spec.maxFromUrl]  建房時採用網址的 max 當人數上限（入口頁可選人數的遊戲才開）；沒帶就用該遊戲的預設值
 * @param {number} [spec.nicknameMax]  暱稱最多幾個字，和入口頁一致（預設 12）
 * @param {() => boolean} [spec.canRename]  現在能不能在房裡改名，預設隨時可以；要和後端的 hooks.canRename 一致
 * @param {number} [spec.toastMs]  toast 預設顯示多久，沒給就用 useToast 的預設值
 * @param {number} [spec.noticeMs]  通知（state.notice）顯示多久，預設同一般 toast
 * @param {(code: string, message: string) => boolean|void} [spec.onError]
 *        進房後收到錯誤時先呼叫（例：播音效、顯示在輸入框下方）；回傳 true＝已自行顯示，不再跳 toast
 * @param {(message: string) => void} [spec.onNotice]  收到通知時先呼叫（例：播音效），toast 照常顯示
 */
export function useRoomEntry(client, {
  lobbyRoute, roomRoute, confirmLeave = () => true, maxFromUrl = false, nicknameMax, canRename, toastMs, noticeMs, onError, onNotice,
}) {
  const { state, roomState } = client
  const route = useRoute()
  const router = useRouter()
  const { toast, showToast } = useToast(toastMs)

  const roomCode = computed(() => (route.query.id || '').toUpperCase())

  // 進房後的錯誤與通知用 toast；進房前的錯誤留給 RoomBlocked／RoomNicknameGate 顯示
  watch(() => state.error, (m) => {
    if (!m || !roomState.room) return
    if (!onError?.(state.errorCode, m)) showToast(m, 'error')
    client.clearError()
  })
  watch(() => state.notice, (m) => {
    if (!m) return
    onNotice?.(m)
    showToast(m, 'info', noticeMs)
    client.clearNotice()
  })

  const askNickname = ref(false)
  const nicknameTaken = computed(() => state.errorCode === 'NICKNAME_TAKEN' && !roomState.room)
  const needNickname = computed(() => askNickname.value || nicknameTaken.value)
  const nicknameError = computed(() => (nicknameTaken.value ? state.error : ''))
  // 被踢出或無法加入時的訊息；空字串＝沒事
  const blocked = computed(() => state.kicked || (!roomState.room && !nicknameTaken.value && state.error) || '')

  // 記住最後一次進房的方式：重試時要用同樣的方式（建房失敗就再建一次；房間其實已建好時伺服器會改成加入）
  let retry = () => {}
  function enter(nickname, isCreating, max) {
    retry = () => enter(nickname, isCreating, max)
    client.connect(roomCode.value, nickname, isCreating, max)
  }
  function joinWithNickname(nickname) {
    client.clearError()
    saveNickname(nickname)
    askNickname.value = false
    enter(nickname, false)
  }

  useSwitchGame(client)
  useRename(client, { maxLength: nicknameMax, canRename })
  const invite = () => openInvite({ link: client.inviteLink(), code: roomState.roomId })

  function goLobby() {
    client.disconnect()
    router.push({ name: lobbyRoute })
  }
  async function leave() {
    if (!await confirmLeave()) return
    await client.leaveRoom()
    goLobby()
  }

  onMounted(() => {
    const id = roomCode.value
    const nickname = route.query.nickname?.trim() || getSavedNickname()
    const isCreating = route.query.create === '1'
    const max = (maxFromUrl && parseInt(route.query.max)) || undefined
    if (!id) { router.push({ name: lobbyRoute }); return }
    if (!nickname) { askNickname.value = true; return }
    if (isCreating) router.replace({ name: roomRoute, query: { id, nickname } })
    enter(nickname, isCreating, max)
  })
  // 瀏覽器返回鍵離開也要斷線，避免留下幽靈在線玩家
  onUnmounted(() => client.disconnect())

  return { roomCode, toast, showToast, needNickname, nicknameError, blocked, joinWithNickname, retry: () => retry(), invite, goLobby, leave }
}
