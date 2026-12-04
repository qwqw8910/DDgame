// ================================================================
//  遊戲 Socket 用戶端共用工廠
//
//  各遊戲的 useXxx() 原本都各自重寫：建立 socket、反應式狀態（view / loading / error / notice / kicked）、
//  註冊 <prefix>:state / notice / error、接上 useRoom、重連後 rejoin、connect / disconnect……
//  這裡收成一份，遊戲只描述自己的事件：
//
//    const client = createGameClient({
//      namespace: '/quoridor', prefix: 'qd', appId: APP_ID, defaultMaxPlayers: 4,
//      syncOnJoin: 'always', syncOnResume: true,
//    })
//    export function useQuoridor() {
//      const { api, emit } = client.use()
//      return { ...api, move: (to) => emit('move', { to }) }   // emit 自動補前綴與 roomId
//    }
//
//  對應的後端框架是 server/lib/gameNamespace.js（同一組 <prefix>:state / notice / error 慣例）。
// ================================================================
import { reactive, readonly } from 'vue'
import { io } from 'socket.io-client'
import { getOrCreatePlayerId } from '@/shared/data/identity.js'
import { useRoom } from '@/shared/composables/useRoom.js'
import { SERVER_URL } from '@/shared/api/config.js'

const SOCKET_DEFAULTS = {
  reconnectionDelay:    1000,
  reconnectionDelayMax: 10000,
  timeout:              10000,
  transports: ['websocket', 'polling'],
  autoConnect: false,
}

/**
 * @param {object} spec
 * @param {string} spec.namespace          Socket.io namespace（例：'/werewolf'）
 * @param {string} spec.prefix             事件前綴（例：'ww' → ww:state）
 * @param {string} spec.appId              room:create 帶的 appId
 * @param {number} [spec.defaultMaxPlayers=6]
 * @param {'always'|'spectator'|false} [spec.syncOnJoin=false]
 *        收到 join-ack 後是否送 <prefix>:sync 索取自己的視圖（觀戰者不會觸發伺服器的 onPlayerJoined）
 * @param {boolean} [spec.syncOnResume=false]  切回前景時送 <prefix>:sync（補拿背景期間漏掉的狀態）
 * @param {object}  [spec.socketOptions]   額外的 io() 選項（例：auth）
 * @param {object}  [spec.extraState]      額外的反應式欄位（例：{ catalog: null }）
 * @param {(view, store) => void} [spec.applyView]  收到視圖時的處理，預設 store.view = view
 * @param {(socket, store) => void} [spec.registerExtra]  註冊遊戲專屬的其他事件
 * @param {(store) => void} [spec.onReset] 進房前與斷線時，重置遊戲專屬的非 store 狀態（例：shallowRef）
 */
export function createGameClient(spec) {
  const {
    namespace, prefix, appId, defaultMaxPlayers = 6,
    syncOnJoin = false, syncOnResume = false,
    socketOptions = {}, extraState = {},
    applyView = (view, store) => { store.view = view },
    registerExtra, onReset,
  } = spec

  const store = reactive({
    view: null,
    loading: false,
    loadingText: '',
    error: '',
    errorCode: '',
    notice: '',   // 一次性通知
    kicked: '',   // 被房主踢出時的訊息
    ...extraState,
  })

  let _socket = null
  let _handlersRegistered = false
  let _reconnectListenerAttached = false
  let _currentRoom = null

  function getSocket() {
    if (!_socket) _socket = io(`${SERVER_URL}${namespace}`, { ...SOCKET_DEFAULTS, ...socketOptions })
    return _socket
  }

  function setError(code, message) {
    store.error = message
    store.errorCode = code
    store.loading = false
  }

  function registerGameHandlers(socket) {
    if (_handlersRegistered) return
    _handlersRegistered = true
    socket.on(`${prefix}:state`, view => applyView(view, store))
    socket.on(`${prefix}:notice`, ({ message }) => { store.notice = message })
    socket.on(`${prefix}:error`, ({ code, message }) => setError(code, message))
    registerExtra?.(socket, store)
  }

  // 每次頁面掛載都會呼叫；socket、事件註冊、useRoom 實例都只建一次
  function use() {
    const socket = getSocket()
    registerGameHandlers(socket)

    const emit = (event, payload = {}) =>
      socket.emit(`${prefix}:${event}`, { roomId: room.roomState.roomId, ...payload })

    const room = useRoom(socket, {
      onJoinAck(data) {
        store.loading = false
        store.error = ''
        store.errorCode = ''
        // join-ack 帶的是公開視圖；玩家稍後會再收到含自己資訊的 <prefix>:state
        if (data.gameState?.phase) applyView(data.gameState, store)
        if (syncOnJoin === 'always' || (syncOnJoin === 'spectator' && data.type === 'spectator')) {
          socket.emit(`${prefix}:sync`, { roomId: data.room?.id ?? room.roomState.roomId })
        }
      },
      ...(syncOnResume && { onResume() { emit('sync') } }),
      onKicked(reason) { store.kicked = reason || '你被房主踢出了房間' },
      onRoomError: setError,
    })

    _currentRoom = room
    if (!_reconnectListenerAttached) {
      _reconnectListenerAttached = true
      socket.on('connect', () => { _currentRoom?.rejoinOnReconnect() })
    }

    function connect(roomId, nickname, isCreating = false, maxPlayers = defaultMaxPlayers) {
      const playerId = getOrCreatePlayerId()
      store.view = null
      store.kicked = ''
      store.loading = true
      store.error = ''
      store.errorCode = ''
      store.loadingText = isCreating ? '建立房間中…' : '加入房間中…'
      onReset?.(store)
      if (isCreating) room.createRoom({ roomId, nickname, playerId, maxPlayers, appId })
      else room.joinRoom({ roomId, nickname, playerId })
    }

    function disconnect() {
      socket.disconnect()
      _socket = null
      _handlersRegistered = false
      _reconnectListenerAttached = false
      _currentRoom = null
      store.view = null
      onReset?.(store)
    }

    // 每個遊戲都有的部分；遊戲 composable 展開後再加上自己的動作
    const api = {
      state: readonly(store),
      roomState: room.roomState,
      connect,
      disconnect,
      clearError()  { store.error = ''; store.errorCode = '' },
      clearNotice() { store.notice = '' },
      copyInviteLink: () => room.copyInviteLink(namespace),
      // 房間操作（轉發 useRoom）
      kickPlayer:           room.kickPlayer,
      transferHost:         room.transferHost,
      leaveRoom:            room.leaveRoom,
      upgradeFromSpectator: room.upgradeFromSpectator,
    }

    return { api, emit, socket, room, store }
  }

  return { use, store }
}
