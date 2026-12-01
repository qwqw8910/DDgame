// ================================================================
//  月夜村莊（狼人殺）— Socket.io Composable（對照 useMountainLodge.js）
//  房間部分（建立 / 加入 / 踢人 / 重連 / 觀戰）由共用 useRoom() 處理；
//  本檔案只處理 ww:* 遊戲事件。
//
//  伺服器每次變動都推一份「該玩家專屬」的完整視圖（ww:state），
//  前端只負責顯示，不在本地推算任何隱藏資訊。
// ================================================================
import { reactive, readonly } from 'vue'
import { io } from 'socket.io-client'
import { getOrCreatePlayerId } from '@/shared/data/identity.js'
import { useRoom } from '@/shared/composables/useRoom.js'
import { SERVER_URL } from '@/shared/api/config.js'
import { APP_ID } from '../data/constants.js'

let _socket = null

function getSocket() {
  if (!_socket) {
    _socket = io(`${SERVER_URL}/werewolf`, {
      reconnectionDelay:    1000,
      reconnectionDelayMax: 10000,
      timeout:              10000,
      transports: ['websocket', 'polling'],
      autoConnect: false,
    })
  }
  return _socket
}

const ww = reactive({
  view: null,      // 伺服器推來的視圖
  loading: false,
  loadingText: '',
  error: '',
  errorCode: '',
  notice: '',
  kicked: '',
})

let _handlersRegistered = false
let _currentRoom = null
let _reconnectListenerAttached = false

function registerGameHandlers(socket) {
  if (_handlersRegistered) return
  _handlersRegistered = true

  socket.on('ww:state', (view) => { ww.view = view })
  socket.on('ww:notice', ({ message }) => { ww.notice = message })
  socket.on('ww:error', ({ code, message }) => {
    ww.error = message
    ww.errorCode = code
    ww.loading = false
  })
}

export function useWerewolf() {
  const socket = getSocket()
  registerGameHandlers(socket)

  const room = useRoom(socket, {
    onJoinAck(data) {
      ww.loading = false
      ww.error = ''
      ww.errorCode = ''
      // 觀戰者只會收到這份公開視圖；玩家稍後會再收到含 me 的 ww:state
      if (data.gameState?.phase) ww.view = data.gameState
    },
    onKicked(reason) {
      ww.kicked = reason || '你被房主踢出了房間'
    },
    onRoomError(code, message) {
      ww.error = message
      ww.errorCode = code
      ww.loading = false
    },
    // 切回前景：索取最新視圖（背景期間可能漏掉事件）
    onResume() {
      socket.emit('ww:sync', { roomId: room.roomState.roomId })
    },
  })

  _currentRoom = room
  if (!_reconnectListenerAttached) {
    _reconnectListenerAttached = true
    socket.on('connect', () => { _currentRoom?.rejoinOnReconnect() })
  }

  // ── 連線進入房間 ──────────────────────────────────────────────
  function connect(roomId, nickname, isCreating = false, maxPlayers = 6) {
    const playerId = getOrCreatePlayerId()
    ww.view = null
    ww.kicked = ''
    ww.loading = true
    ww.error = ''
    ww.errorCode = ''
    ww.loadingText = isCreating ? '建立房間中…' : '加入房間中…'
    if (isCreating) room.createRoom({ roomId, nickname, playerId, maxPlayers, appId: APP_ID })
    else room.joinRoom({ roomId, nickname, playerId })
  }

  const emit = (event, payload = {}) =>
    socket.emit(event, { roomId: room.roomState.roomId, ...payload })

  return {
    state: readonly(ww),
    roomState: room.roomState,
    connect,
    // 遊戲操作
    setSettings:  (patch) => emit('ww:settings', patch),
    setBots:      (size) => emit('ww:bots', { size }),
    startGame:    () => emit('ww:start'),
    confirmRole:  () => emit('ww:confirm-role'),
    setPrank:     (targetId, text) => emit('ww:set-prank', { targetId, text }),
    nightAct:     (payload) => emit('ww:night-act', payload),
    guess:        (target) => emit('ww:guess', { target }),
    prankConfirm: (undo = false) => emit('ww:prank-confirm', { undo }),
    wolfChat:     (text) => emit('ww:wolf-chat', { text }),
    endSpeech:    () => emit('ww:speak-end'),
    endLastWords: () => emit('ww:lastwords-end'),
    hunterShoot:  (target) => emit('ww:hunter-shoot', { target }),
    vote:         (target) => emit('ww:vote', { target }),
    playAgain:    () => emit('ww:again'),
    clearError()  { ww.error = ''; ww.errorCode = '' },
    clearNotice() { ww.notice = '' },
    disconnect() {
      socket.disconnect()
      _socket = null
      _handlersRegistered = false
      _reconnectListenerAttached = false
      _currentRoom = null
      ww.view = null
    },
    copyInviteLink: () => room.copyInviteLink('/werewolf'),
    // 房間操作（轉發 useRoom）
    kickPlayer:           room.kickPlayer,
    transferHost:         room.transferHost,
    leaveRoom:            room.leaveRoom,
    upgradeFromSpectator: room.upgradeFromSpectator,
  }
}
