// ================================================================
//  房間制 App 的 socket：一個 App 一條連線，事件只註冊一次，重連後自動回到房間
//
//  遊戲用 createGameClient（已包含這裡）；資料不是「一局遊戲」的 App（例：分帳）直接用這個：
//
//    const connection = createGameSocket({ namespace: '/split-bill', registerHandlers(socket) { ... } })
//    export function useSplitBill() {
//      const { socket, room, disconnect } = connection.use({ onJoinAck() { ... } })
//    }
// ================================================================
import { io } from 'socket.io-client'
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
 * @param {string} spec.namespace  Socket.io namespace（例：'/werewolf'；預設 namespace 用 ''）
 * @param {(socket) => void} spec.registerHandlers  註冊 App 自己的事件，每條 socket 只呼叫一次
 * @param {object} [spec.socketOptions]  額外的 io() 選項（例：auth）
 */
export function createGameSocket({ namespace, registerHandlers, socketOptions = {} }) {
  let _socket = null
  let _currentRoom = null   // 目前頁面使用中的 room 實例；重連時只 rejoin 這一個

  function getSocket() {
    if (_socket) return _socket
    _socket = io(`${SERVER_URL}${namespace}`, { ...SOCKET_DEFAULTS, ...socketOptions })
    registerHandlers(_socket)
    _socket.on('connect', () => { _currentRoom?.rejoinOnReconnect() })
    return _socket
  }

  // 每次頁面掛載都會呼叫；socket 與事件註冊只建一次，roomCallbacks 以最新的為準
  function use(roomCallbacks) {
    const socket = getSocket()
    const room = useRoom(socket, roomCallbacks)
    _currentRoom = room

    function disconnect() {
      room.dispose()
      socket.disconnect()
      if (_socket !== socket) return // 已經換成新的連線，不能把它清掉
      _socket = null
      _currentRoom = null
    }
    return { socket, room, disconnect }
  }

  return { use }
}
