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
//  較早的遊戲（懂我再說、字元風暴）逐一收事件、沒有整份視圖，用 prefix: ''、roomHooks、extraState 接上。
//
//  對應的後端框架是 server/lib/gameNamespace.js（同一組 <prefix>:state / notice / error 慣例）。
// ================================================================
import { reactive, readonly } from 'vue'
import { getOrCreatePlayerId } from '@/shared/data/identity.js'
import { shareLink } from '@/shared/data/shareLink.js'
import { createGameSocket } from '@/shared/composables/createGameSocket.js'
import { watchSlowStart } from '@/shared/composables/watchSlowStart.js'

/**
 * @param {object} spec
 * @param {string} spec.namespace          Socket.io namespace（例：'/werewolf'；預設 namespace 用 ''）
 * @param {string} spec.prefix             事件前綴（例：'ww' → ww:state；'' = 不加前綴）
 * @param {string} spec.appId              room:create 帶的 appId
 * @param {number} [spec.defaultMaxPlayers=6]
 * @param {'always'|'spectator'|false} [spec.syncOnJoin=false]
 *        收到 join-ack 後是否送 <prefix>:sync 索取自己的視圖（觀戰者不會觸發伺服器的 onPlayerJoined）
 * @param {boolean} [spec.syncOnResume=false]  切回前景時送 <prefix>:sync（補拿背景期間漏掉的狀態）
 * @param {object}  [spec.socketOptions]   額外的 io() 選項（例：auth）
 * @param {object}  [spec.extraState]      額外的反應式欄位（例：{ catalog: null }）
 * @param {(view, store) => void} [spec.applyView]  收到視圖時的處理，預設 store.view = view
 * @param {(socket, store) => void} [spec.registerExtra]  註冊遊戲專屬的其他事件
 * @param {(store, reason: 'connect'|'disconnect') => void} [spec.onReset]
 *        進房前與斷線時，重置遊戲專屬的狀態（例：shallowRef、extraState）
 * @param {(store) => object} [spec.roomHooks]
 *        房間事件的額外處理：onJoinAck(data)、onPlayersUpdated(players)、onHostChanged(newHostId)
 * @param {{ create: string, join: string }} [spec.loadingTexts]  進房時的載入文字
 */
export function createGameClient(spec) {
  const {
    namespace, prefix, appId, defaultMaxPlayers = 6,
    syncOnJoin = false, syncOnResume = false,
    socketOptions = {}, extraState = {},
    applyView = (view, store) => { store.view = view },
    registerExtra, onReset, roomHooks = () => ({}),
    loadingTexts = { create: '建立房間中…', join: '加入房間中…' },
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

  const eventName = name => (prefix ? `${prefix}:${name}` : name)

  function setError(code, message) {
    store.error = message
    store.errorCode = code
    store.loading = false
  }

  const connection = createGameSocket({
    namespace, socketOptions,
    registerHandlers(socket) {
      socket.on(eventName('state'), view => applyView(view, store))
      socket.on(eventName('notice'), ({ message }) => { store.notice = message })
      socket.on(eventName('error'), ({ code, message }) => setError(code, message))
      registerExtra?.(socket, store)
    },
  })

  let stopWaiting = () => {}

  // 每次頁面掛載都會呼叫；socket、事件註冊、useRoom 實例都只建一次
  function use() {
    const emit = (event, payload = {}) =>
      socket.emit(eventName(event), { roomId: room.roomState.roomId, ...payload })

    const extraHooks = roomHooks(store)
    const { socket, room, disconnect: closeSocket } = connection.use({
      ...extraHooks,
      onJoinAck(data) {
        store.loading = false
        store.error = ''
        store.errorCode = ''
        // join-ack 帶的是公開視圖；玩家稍後會再收到含自己資訊的 <prefix>:state
        if (data.gameState?.phase) applyView(data.gameState, store)
        if (syncOnJoin === 'always' || (syncOnJoin === 'spectator' && data.type === 'spectator')) {
          socket.emit(eventName('sync'), { roomId: data.room?.id ?? room.roomState.roomId })
        }
        extraHooks.onJoinAck?.(data)
      },
      ...(syncOnResume && { onResume() { emit('sync') } }),
      onKicked(reason) { store.kicked = reason || '你被房主踢出了房間' },
      // 換頁由 useSwitchGame 處理；新頁面下載完之前先蓋住舊畫面
      onMoved() {
        stopWaiting()
        store.loading = true
        store.loadingText = '換遊戲中，大家一起過去…'
      },
      onRoomError: setError,
    })

    // options：建房選項，由遊戲決定內容（room:create 的 options）
    function connect(roomId, nickname, isCreating = false, maxPlayers = defaultMaxPlayers, options = {}) {
      const playerId = getOrCreatePlayerId()
      store.view = null
      store.kicked = ''
      store.loading = true
      store.error = ''
      store.errorCode = ''
      stopWaiting()
      stopWaiting = watchSlowStart(socket, isCreating ? loadingTexts.create : loadingTexts.join,
        (text) => { store.loadingText = text })
      onReset?.(store, 'connect')
      if (isCreating) room.createRoom({ roomId, nickname, playerId, maxPlayers, appId, options })
      else room.joinRoom({ roomId, nickname, playerId })
    }

    function disconnect() {
      stopWaiting()
      closeSocket()
      store.view = null
      onReset?.(store, 'disconnect')
    }

    // 每個遊戲都有的部分；遊戲 composable 展開後再加上自己的動作
    const api = {
      state: readonly(store),
      roomState: room.roomState,
      connect,
      disconnect,
      clearError()  { store.error = ''; store.errorCode = '' },
      clearNotice() { store.notice = '' },
      // 邀請連結：入口頁的路徑和 namespace 同名，房號參數是 room；不一樣的遊戲自己覆寫
      inviteLink: () => shareLink(appId, `${namespace}?room=${room.roomState.roomId}`),
      // 房間操作（轉發 useRoom）
      kickPlayer:           room.kickPlayer,
      transferHost:         room.transferHost,
      rename:               room.rename,
      switchGame:           room.switchGame,
      leaveRoom:            room.leaveRoom,
      upgradeFromSpectator: room.upgradeFromSpectator,
    }

    return { api, emit, socket, room, store }
  }

  return { use, store }
}
