// ================================================================
//  步步為營 — Socket.io Composable（對照 useDotsBoxes.js）
//  房間部分由共用 useRoom() 處理；本檔只處理 qd:* 遊戲事件。
//  伺服器每次狀態變動都推一份完整視圖（qd:state）；前端不重寫跳棋規則，
//  合法落點直接用視圖裡的 legalMoves，擋板合法性（含堵路）由伺服器裁決。
// ================================================================
import { reactive, readonly } from 'vue'
import { io } from 'socket.io-client'
import { getOrCreatePlayerId } from '@/shared/data/identity.js'
import { useRoom } from '@/shared/composables/useRoom.js'
import { SERVER_URL } from '@/shared/api/config.js'
import { APP_ID, MAX_PLAYERS } from '../data/constants.js'

let _socket = null

function getSocket() {
  if (!_socket) {
    _socket = io(`${SERVER_URL}/quoridor`, {
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      timeout: 10000,
      transports: ['websocket', 'polling'],
      autoConnect: false,
    })
  }
  return _socket
}

const qd = reactive({
  view: null,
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
  socket.on('qd:state', (view) => { qd.view = view })
  socket.on('qd:notice', ({ message }) => { qd.notice = message })
  socket.on('qd:error', ({ code, message }) => {
    qd.error = message
    qd.errorCode = code
    qd.loading = false
  })
}

export function useQuoridor() {
  const socket = getSocket()
  registerGameHandlers(socket)

  const room = useRoom(socket, {
    onJoinAck(data) {
      qd.loading = false
      qd.error = ''
      qd.errorCode = ''
      if (data.gameState?.phase) qd.view = data.gameState
      // 觀戰者不會觸發伺服器的 onPlayerJoined，主動索取自己的視圖
      socket.emit('qd:sync', { roomId: data.room?.id ?? room.roomState.roomId })
    },
    // 切回前景：補拿背景期間漏掉的 qd:state（iOS 凍結時伺服器推的狀態會遺失）
    onResume() { socket.emit('qd:sync', { roomId: room.roomState.roomId }) },
    onKicked(reason) { qd.kicked = reason || '你被房主踢出了房間' },
    onRoomError(code, message) {
      qd.error = message
      qd.errorCode = code
      qd.loading = false
    },
  })

  _currentRoom = room
  if (!_reconnectListenerAttached) {
    _reconnectListenerAttached = true
    socket.on('connect', () => { _currentRoom?.rejoinOnReconnect() })
  }

  function connect(roomId, nickname, isCreating = false) {
    const playerId = getOrCreatePlayerId()
    qd.view = null
    qd.kicked = ''
    qd.loading = true
    qd.error = ''
    qd.errorCode = ''
    qd.loadingText = isCreating ? '建立房間中…' : '加入房間中…'
    if (isCreating) room.createRoom({ roomId, nickname, playerId, maxPlayers: MAX_PLAYERS, appId: APP_ID })
    else room.joinRoom({ roomId, nickname, playerId })
  }

  const emit = (event, payload = {}) =>
    socket.emit(event, { roomId: room.roomState.roomId, ...payload })

  return {
    state: readonly(qd),
    roomState: room.roomState,
    connect,
    setOptions: (options) => emit('qd:set-options', { options }),
    start:      () => emit('qd:start'),
    move:       (to) => emit('qd:move', { to }),
    placeWall:  (wall) => emit('qd:wall', { wall }),
    resign:     () => emit('qd:resign'),
    restart:    () => emit('qd:restart'),
    clearError()  { qd.error = ''; qd.errorCode = '' },
    clearNotice() { qd.notice = '' },
    disconnect() {
      socket.disconnect()
      _socket = null
      _handlersRegistered = false
      _reconnectListenerAttached = false
      _currentRoom = null
      qd.view = null
    },
    copyInviteLink: () => room.copyInviteLink('/quoridor'),
    kickPlayer:           room.kickPlayer,
    transferHost:         room.transferHost,
    leaveRoom:            room.leaveRoom,
    upgradeFromSpectator: room.upgradeFromSpectator,
  }
}
