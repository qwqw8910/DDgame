// ================================================================
//  默契字囊團：字元風暴 — Socket.io Composable
//  socket／房間／重連的共用部分在 shared/composables/createGameClient.js；
//  cs:* 事件在 csEvents.js、狀態欄位與倒數在 csState.js，本檔負責組裝與遊戲動作。
// ================================================================
import { computed } from 'vue'
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { THEME_ALL } from '../data/themes.js'
import { loadSeenWordIds } from '../data/seenWords.js'
import { freshGame, createCountdown } from './csState.js'
import { createCsEvents } from './csEvents.js'

let myPlayerId = () => ''
let guessResultHandler = null

const client = createGameClient({
  namespace: '/character-storm', prefix: 'cs', appId: 'character-storm', defaultMaxPlayers: 6,
  extraState: freshGame(),
  registerExtra: socket => events.register(socket),
  roomHooks: store => ({
    onJoinAck({ gameState }) {
      if (!gameState) return
      store.status          = gameState.roundPhase || gameState.status || 'waiting'
      store.themePreference = gameState.themePreference ?? THEME_ALL
      events.applyRoles(gameState.players)
    },
  }),
  // 狀態是模組層級單例：換房（含重新建立房間）時必須清掉上一局殘留，否則新房會顯示舊房的遊戲畫面
  onReset(store, reason) {
    events.cancelReveal()
    countdown.stop()
    if (reason === 'connect') Object.assign(store, freshGame())
  },
})
const countdown = createCountdown(client.store)
const events = createCsEvents({
  store: client.store, countdown,
  myId: () => myPlayerId(),
  onGuessResult: result => guessResultHandler?.(result),
})

export function useCharacterStorm() {
  const { api, emit, room, store } = client.use()
  myPlayerId = () => room.roomState.myPlayerId

  function connect(roomId, nickname, isCreating = false, maxPlayers = 6, themePreference = THEME_ALL, spyEnabled = false) {
    api.connect(roomId, nickname, isCreating, maxPlayers, { themePreference, spyEnabled })
    store.themePreference = themePreference
  }

  // 合併 roomState.players（含 nickname / is_online 等）與 rolesById（role / quota）
  const playersWithRoles = computed(() => room.roomState.players.map(p => ({
    ...p,
    role:  store.rolesById[p.id]?.role  ?? null,
    quota: store.rolesById[p.id]?.quota ?? null,
  })))

  return {
    ...api,
    connect,
    playersWithRoles,
    startGame:    () => emit('start', { seenWordIds: loadSeenWordIds() }),
    submitHint:   (text) => emit('submit-hint', { text }),
    activateSpy:  (targetId) => emit('spy-target', { targetId }),
    submitGuess:  (answer) => emit('submit-guess', { answer }),
    nextTurn:     () => emit('next-round'),
    decidePool:   (repeat) => emit('pool-decision', { repeat }),
    continueGame: () => emit('continue'),
    resetToLobby: () => emit('reset-lobby'),
    endGame:      () => emit('end-game'),
    setTheme:     (themePreference) => emit('set-theme', { themePreference }),
    sendReaction: (toPlayerId, emoji) => emit('react', { toPlayerId, emoji }),
    onGuessResult: (cb) => { guessResultHandler = cb },
  }
}
