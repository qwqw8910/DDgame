// ================================================================
//  統一房間模組 — 前端 Composable：useRoom()
//
//  提供所有 room:* 事件的響應式狀態與操作方法。
//  通常不直接使用：遊戲走 createGameClient，其他 App 走 createGameSocket。
//
//  使用方式：
//    const { roomState, connectRoom, leaveRoom, kickPlayer, ... } = useRoom(socket)
//
//  room:join-ack payload：
//    { type: 'player'|'reconnect'|'spectator', room, players, spectators, myPlayerId, gameState }
// ================================================================

import { reactive, readonly } from 'vue'
import { getOrCreatePlayerSecret, resetPlayerId } from '@/shared/data/identity.js'
import roomProtocol from '@protocol/room.json'

// ── 事件名稱與錯誤碼：唯一來源是 server/protocol/room.json（後端 room/events.js 讀同一份）──
// 事件去掉 ROOM_ 前綴（ROOM_JOIN_ACK → JOIN_ACK），錯誤碼保留 ERR_ 名稱（ERR_ROOM_EXISTS）。
export const ROOM_EVENTS = Object.freeze({
  ...Object.fromEntries(Object.entries(roomProtocol.events).map(([k, v]) => [k.replace(/^ROOM_/, ''), v])),
  ...roomProtocol.errors,
})

const RENAME_TIMEOUT_MS = 6000

// 每條 socket 只建一個實例：頁面每次掛載都會再呼叫 useRoom()，
// 若每次都重新 socket.on，listener 會一直疊加（事件被處理 N 次）。
const _instances = new WeakMap()

/**
 * 建立共用房間狀態與 socket 事件綁定。
 *
 * @param {import('socket.io-client').Socket} socket - 已建立的 socket 實例
 * @param {object} callbacks - 可選回調
 *   callbacks.onJoinAck(data)         - 收到 join-ack（含 gameState）
 *   callbacks.onPlayersUpdated(players)
 *   callbacks.onKicked(reason)
 *   callbacks.onMoved({ appId, roomId }) - 房間換成別款遊戲了（帶人過去的是 useSwitchGame）
 *   callbacks.onHostChanged(newHostId)
 *   callbacks.onSpectatorCanJoin()
 *   callbacks.onRoomError(code, message)
 *   callbacks.onResume()              - 切回前景且 socket 看似仍連線時（應索取最新遊戲狀態）
 */
export function useRoom(socket, callbacks = {}) {
  const existing = _instances.get(socket)
  if (existing) {
    existing.setCallbacks(callbacks) // 以最新呼叫者的 callbacks 為準
    return existing.api
  }

  const roomState = reactive({
    // 房間
    roomId:    '',
    room:      null,
    // 玩家清單
    players:   [],
    spectators: [],
    // 自身身份
    myPlayerId: '',
    myNickname: '',
    isHost:     false,
    isSpectator: false,
    // 連線
    connected:      false,
    // 已收到 join-ack、人在房內（斷線期間仍為 true，供「重新連線中」提示判斷）
    inRoom:         false,
    // 加入類型（'player' | 'reconnect' | 'spectator'）
    joinType: null,
    // 觀戰者可升為玩家
    spectatorCanJoin: false,
    // 房間換成別款遊戲：{ appId, roomId } 是新房間
    movedTo: null,
    // 錯誤
    error:     '',
    errorCode: '',
    // 遊戲狀態（由後端 buildGameState hook 決定內容，透傳給遊戲 composable）
    gameState: null,
  })

  let _callbacks = callbacks
  let _handlersRegistered = false
  // 收到 join-ack 後才算真正在房間內；首次連線時不可 rejoin（否則會搶在 create 之前送出 join → 找不到房間）
  let _hasJoined = false
  // 進這間房時用的 secret（不放進 roomState）。重連要用同一個：別的分頁可能已經退出房間、換掉 localStorage 裡的
  let _secret = ''
  function _setJoined(v) {
    _hasJoined       = v
    roomState.inRoom = v
  }
  // 名字以座位上的為準：可能剛改過名，或在別的分頁改的。重連、換遊戲都會帶著它
  function _syncMyNickname() {
    const me = roomState.players.find(p => p.id === roomState.myPlayerId)
    if (me) roomState.myNickname = me.nickname
  }

  // 手機切回前景 / 網路恢復時立刻重連，不等指數退避（最長 reconnectionDelayMax）
  // socket.active：仍在自動重連中（非手動 disconnect）—— 避免把已棄用的舊 socket 叫回來
  function _reconnectNow() {
    if (document.visibilityState !== 'visible') return
    if (!_hasJoined || !socket.active) return
    // iOS 背景時 JS 被凍結，連線可能早已死掉但 socket.connected 仍為 true（心跳計時器沒跑）。
    // 交給遊戲送一次同步請求：連線已死 → 送出時 engine.io 檢查心跳逾時並觸發重連；
    // 連線正常 → 直接補拿背景期間漏掉的狀態。
    if (socket.connected) { _callbacks.onResume?.(); return }
    socket.disconnect()
    socket.connect() // 觸發 connect → rejoinOnReconnect
  }

  // 這條 socket 不再使用時呼叫（createGameSocket 的 disconnect）：移除掛在頁面上的監聽器
  function dispose() {
    document.removeEventListener('visibilitychange', _reconnectNow)
    window.removeEventListener('online', _reconnectNow)
  }

  function _registerHandlers() {
    // 同一個函式重複 add 只會掛一次；放在這裡，dispose 之後再進房也會重新掛上
    document.addEventListener('visibilitychange', _reconnectNow)
    window.addEventListener('online', _reconnectNow)
    if (_handlersRegistered) return
    _handlersRegistered = true

    socket.on('connect',    () => { roomState.connected = true })
    socket.on('disconnect', () => { roomState.connected = false })

    // ── 加入/重連確認 ───────────────────────────────────────
    socket.on(ROOM_EVENTS.JOIN_ACK, (data) => {
      roomState.joinType  = data.type
      roomState.room      = data.room
      roomState.players   = data.players   ?? []
      roomState.spectators = data.spectators ?? []
      roomState.myPlayerId = data.myPlayerId
      roomState.gameState  = data.gameState ?? null
      roomState.isHost     = data.room?.host_player_id === data.myPlayerId
      roomState.isSpectator = data.type === 'spectator'
      _syncMyNickname()
      roomState.error      = ''
      roomState.errorCode  = ''
      _setJoined(true)
      _callbacks.onJoinAck?.(data)
    })

    // ── 玩家清單更新 ────────────────────────────────────────
    socket.on(ROOM_EVENTS.PLAYERS_UPDATED, ({ players }) => {
      roomState.players = players
      roomState.isHost  = roomState.room?.host_player_id === roomState.myPlayerId
      _syncMyNickname()
      _callbacks.onPlayersUpdated?.(players)
    })

    // ── 新玩家加入 ──────────────────────────────────────────
    socket.on(ROOM_EVENTS.PLAYER_JOINED, ({ player }) => {
      const idx = roomState.players.findIndex(p => p.id === player.id)
      if (idx === -1) roomState.players.push(player)
      else roomState.players[idx] = { ...roomState.players[idx], ...player }
    })

    // ── 玩家重連 ────────────────────────────────────────────
    socket.on(ROOM_EVENTS.PLAYER_RECONNECTED, ({ playerId, nickname }) => {
      const idx = roomState.players.findIndex(p => p.id === playerId)
      if (idx >= 0) roomState.players[idx] = { ...roomState.players[idx], is_online: true, nickname }
    })

    // ── 玩家離線 ────────────────────────────────────────────
    socket.on(ROOM_EVENTS.PLAYER_OFFLINE, ({ playerId }) => {
      const idx = roomState.players.findIndex(p => p.id === playerId)
      if (idx >= 0) roomState.players[idx] = { ...roomState.players[idx], is_online: false }
    })

    // ── 玩家離開 ────────────────────────────────────────────
    socket.on(ROOM_EVENTS.PLAYER_LEFT, ({ playerId }) => {
      roomState.players = roomState.players.filter(p => p.id !== playerId)
    })

    // ── 觀戰者清單更新 ──────────────────────────────────────
    socket.on(ROOM_EVENTS.SPECTATORS_UPDATED, ({ spectators }) => {
      roomState.spectators = spectators
    })

    // ── 觀戰者現在可升為玩家 ────────────────────────────────
    socket.on(ROOM_EVENTS.SPECTATOR_CAN_JOIN, () => {
      roomState.spectatorCanJoin = true
      _callbacks.onSpectatorCanJoin?.()
    })

    // ── 房主更換 ────────────────────────────────────────────
    socket.on(ROOM_EVENTS.HOST_CHANGED, ({ newHostId }) => {
      if (roomState.room) roomState.room = { ...roomState.room, host_player_id: newHostId }
      roomState.isHost = newHostId === roomState.myPlayerId
      _callbacks.onHostChanged?.(newHostId)
    })

    // ── 被踢出 ──────────────────────────────────────────────
    socket.on(ROOM_EVENTS.KICKED, ({ reason } = {}) => {
      // 座位已被伺服器移除：停止自動重連 rejoin，否則會以新玩家身分被拉回。
      // 不換 playerId、不加黑名單 —— 被踢的人可以直接改名後再進來。
      _setJoined(false)
      _callbacks.onKicked?.(reason)
    })

    // ── 房間換成別款遊戲 ────────────────────────────────────
    // 換的當下通知全房；之後用舊房號進來（重連、舊的邀請連結）也會收到，這時不會有 join-ack
    socket.on(ROOM_EVENTS.MOVED, (to) => {
      _setJoined(false)
      roomState.movedTo = to
      _callbacks.onMoved?.(to)
    })

    // ── 房間錯誤 ────────────────────────────────────────────
    socket.on(ROOM_EVENTS.ERROR, ({ code, message }) => {
      roomState.error     = message
      roomState.errorCode = code
      _callbacks.onRoomError?.(code, message)
    })
  }

  // ── 房間操作 ─────────────────────────────────────────────────

  // 換到另一間房時清掉上一間的殘留（否則 join-ack 前會短暫顯示舊房的玩家）
  function _resetIfSwitching(roomId) {
    if (roomState.roomId === roomId) return
    roomState.room             = null
    roomState.players          = []
    roomState.spectators       = []
    roomState.isHost           = false
    roomState.isSpectator      = false
    roomState.joinType         = null
    roomState.spectatorCanJoin = false
    roomState.gameState        = null
  }

  /**
   * 建立新房間並加入（房主）。
   * @param {object} opts - { roomId, nickname, playerId, maxPlayers, appId, options }
   */
  function createRoom({ roomId, nickname, playerId, maxPlayers = 6, appId = '', options = {} }) {
    _registerHandlers()
    _setJoined(false)
    _resetIfSwitching(roomId)
    roomState.movedTo    = null
    roomState.error      = ''
    roomState.errorCode  = ''
    roomState.roomId     = roomId
    roomState.myPlayerId = playerId
    roomState.myNickname = nickname
    _secret = getOrCreatePlayerSecret()

    const doEmit = () =>
      socket.emit(ROOM_EVENTS.CREATE, { roomId, nickname, playerId, secret: _secret, maxPlayers, appId, options })

    if (!socket.connected) {
      socket.once('connect', doEmit)
      socket.connect()
    } else {
      doEmit()
    }
  }

  /**
   * 加入既有房間（或重連）。
   * @param {object} opts - { roomId, nickname, playerId }
   */
  function joinRoom({ roomId, nickname, playerId }) {
    _registerHandlers()
    _setJoined(false)
    _resetIfSwitching(roomId)
    roomState.movedTo    = null
    roomState.error      = ''
    roomState.errorCode  = ''
    roomState.roomId     = roomId
    roomState.myPlayerId = playerId
    roomState.myNickname = nickname
    _secret = getOrCreatePlayerSecret()

    const doEmit = () =>
      socket.emit(ROOM_EVENTS.JOIN, { roomId, nickname, playerId, secret: _secret })

    if (!socket.connected) {
      socket.once('connect', doEmit)
      socket.connect()
    } else {
      doEmit()
    }
  }

  /** socket 重連後自動重送 join（由遊戲 composable 的 connect 事件呼叫） */
  function rejoinOnReconnect() {
    // 伺服器已恢復連線狀態（connectionStateRecovery）：會自己補發 join-ack 與遊戲狀態，不必重送 join
    if (socket.recovered) return
    if (_hasJoined && roomState.myNickname && roomState.roomId && roomState.myPlayerId) {
      socket.emit(ROOM_EVENTS.JOIN, {
        roomId:   roomState.roomId,
        nickname: roomState.myNickname,
        playerId: roomState.myPlayerId,
        secret:   _secret,
      })
    }
  }

  /**
   * 主動離開房間：通知伺服器移除座位，並清掉本地的房間記憶與身分。
   * 不清的話 socket 重連時 rejoinOnReconnect 會把人拉回剛退出的房間；
   * 換掉 playerId 與 secret 則確保下次進房是全新的人（不會接回舊座位 / 分數 / 角色）。
   */
  function leaveRoom() {
    // 回傳 Promise：呼叫端要 await 後才能 disconnect。socket.io 會丟掉斷線後才處理的封包，
    // leave 與 disconnect 背靠背送出時伺服器收不到 leave，退出會被當成掉線而留下離線幽靈。
    const acked = new Promise((resolve) => {
      if (!socket.connected) return resolve()
      const timer = setTimeout(resolve, 1500)
      socket.emit(ROOM_EVENTS.LEAVE, () => { clearTimeout(timer); resolve() })
    })
    _setJoined(false)
    roomState.roomId     = ''
    roomState.myNickname = ''
    resetPlayerId()
    return acked
  }

  /** 換個遊戲：開一間另一款遊戲的新房間，全房一起過去（僅房主） */
  function switchGame({ appId, roomId, maxPlayers }) {
    socket.emit(ROOM_EVENTS.SWITCH_GAME, { appId, toRoomId: roomId, maxPlayers })
  }

  /**
   * 在房裡改名（分數、房主、座位都留著）。新名字由 PLAYERS_UPDATED 送達。
   * @returns {Promise<string>}  失敗原因；空字串＝成功
   */
  function rename(nickname) {
    return new Promise((resolve) => {
      socket.timeout(RENAME_TIMEOUT_MS).emit(ROOM_EVENTS.RENAME, { nickname }, (timedOut, result) => {
        if (timedOut) return resolve('沒有收到回應，請再試一次')
        resolve(result.ok ? '' : result.message)
      })
    })
  }

  /** 觀戰者升為玩家 */
  function upgradeFromSpectator() {
    socket.emit(ROOM_EVENTS.SPECTATOR_JOIN)
    roomState.spectatorCanJoin = false
  }

  /** 切換準備狀態 */
  function setReady(ready) {
    socket.emit(ROOM_EVENTS.READY, { ready: !!ready })
  }

  /** 踢出玩家（僅房主） */
  function kickPlayer(targetPlayerId) {
    socket.emit(ROOM_EVENTS.KICK, { targetPlayerId })
  }

  /** 轉移房主 */
  function transferHost(targetPlayerId) {
    socket.emit(ROOM_EVENTS.TRANSFER_HOST, { targetPlayerId })
  }

  const api = {
    roomState: readonly(roomState),
    createRoom,
    joinRoom,
    rejoinOnReconnect,
    leaveRoom,
    upgradeFromSpectator,
    setReady,
    kickPlayer,
    transferHost,
    rename,
    switchGame,
    dispose,
    ROOM_EVENTS,
  }
  _instances.set(socket, { api, setCallbacks: (cb) => { _callbacks = cb } })
  return api
}
