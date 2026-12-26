// ================================================================
//  懂我再說 — Socket.io Composable
//  socket／房間／重連的共用部分在 shared/composables/createGameClient.js；本檔只處理這款的遊戲事件。
//
//  這款較早做，事件沒有前綴、逐一更新狀態（沒有整份視圖），房間的 status 與玩家分數也由遊戲事件帶回。
// ================================================================
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { shareLink } from '@/shared/data/shareLink.js'
import { SERVER_URL } from '@/shared/api/config.js'

// 每一回合開始時要清掉的欄位
const freshRound = () => ({
  guesses: [],
  hasSubmittedAnswer: false,
  hasSubmittedGuess: false,
  myCurrentGuess: null,     // 自己的猜測（樂觀更新）
  guessSubmitted: 0,
  guessTotal: 0,
  guessSubmittedIds: [],
  previewQuestion: null,    // 只有被猜者收得到
  previewSwapCount: 0,
})

// 頁面的回呼（畫面效果用）；每次進房間頁都換成最新的一組
let page = {}

const client = createGameClient({
  namespace: '', prefix: '', appId: 'know-me', defaultMaxPlayers: 8,
  loadingTexts: { create: '建立房間中…', join: '連線中…' },
  extraState: {
    room: null,
    players: [],
    myPlayerId: '',
    isHost: false,
    topics: [],
    currentRound: null,
    currentQuestion: null,
    isSubject: false,
    previewSwapLimit: 3,
    floatingReactions: [],
    ...freshRound(),
  },
  registerExtra: registerGameEvents,
  roomHooks: store => ({
    onJoinAck(data) {
      const gs = data.gameState
      Object.assign(store, {
        room: data.room, players: data.players ?? [], myPlayerId: data.myPlayerId,
        topics: gs?.topics ?? [], currentQuestion: gs?.currentQuestion ?? null, guesses: gs?.guesses ?? [],
      })
      updateHost(store)
      setRound(store, gs?.currentRound ?? null)

      const status = store.currentRound?.status
      if (['guessing', 'revealing'].includes(status)) {
        const mine = store.guesses.find(g => g.player_id === store.myPlayerId)
        store.hasSubmittedGuess = !!mine
        if (mine) store.myCurrentGuess = mine.guess
      }
      if (status === 'selecting_answer' && store.isSubject) {
        store.hasSubmittedAnswer = !!store.currentRound.subject_answer
      }
      page.onJoined?.()
    },
    onPlayersUpdated(players) {
      store.players = players
      updateHost(store)
    },
    onHostChanged(newHostId) {
      if (store.room) store.room = { ...store.room, host_player_id: newHostId }
      updateHost(store)
    },
  }),
  onReset(store, reason) {
    if (reason !== 'connect') return
    Object.assign(store, freshRound(), { room: null, players: [], currentRound: null, currentQuestion: null, isSubject: false })
  },
})

function updateHost(store) {
  store.isHost = !!store.room && store.room.host_player_id === store.myPlayerId
}
function setRound(store, round) {
  store.currentRound = round
  store.isSubject = !!round && round.subject_player_id === store.myPlayerId
}

function registerGameEvents(socket, store) {
  socket.on('connect', startKeepalive)
  socket.on('disconnect', stopKeepalive)

  socket.on('game_started', ({ room, currentRound, topics }) => {
    Object.assign(store, freshRound(), { room, currentQuestion: null })
    if (Array.isArray(topics)) store.topics = topics
    updateHost(store)
    setRound(store, currentRound)
  })

  // currentQuestion 沒帶＝沿用目前的題目
  socket.on('round_updated', ({ currentRound, currentQuestion }) => {
    if (currentRound.id !== store.currentRound?.id) Object.assign(store, freshRound())
    setRound(store, currentRound)
    if (currentQuestion !== undefined) store.currentQuestion = currentQuestion
  })

  socket.on('preview_question', ({ question, swapCount, swapLimit }) => {
    store.previewQuestion  = question
    store.previewSwapCount = swapCount
    store.previewSwapLimit = swapLimit
  })

  socket.on('answer_accepted', ({ answer }) => {
    store.hasSubmittedAnswer = true
    page.onAnswerAccepted?.(answer)
  })

  socket.on('guess_progress', ({ submitted, total, submittedIds }) => {
    store.guessSubmitted    = submitted
    store.guessTotal        = total
    store.guessSubmittedIds = submittedIds || []
  })

  socket.on('round_revealed', ({ currentRound, guesses, players }) => {
    Object.assign(store, { currentRound, guesses, players })
    page.onRoundRevealed?.({ currentRound, guesses })
  })

  socket.on('game_finished', ({ room, players }) => { Object.assign(store, { room, players }) })

  socket.on('game_restarted', ({ room, players }) => {
    Object.assign(store, freshRound(), { room, players, currentRound: null, currentQuestion: null })
  })

  let reactionId = 0
  socket.on('reaction_broadcast', ({ emoji, nickname }) => {
    const id = ++reactionId
    const list = store.floatingReactions
    list.push({ id, emoji, nickname })
    // 限制畫面上同時飛舞的 emoji 數量，避免大量同時 animation 拖累主執行緒
    if (list.length > 12) list.splice(0, list.length - 12)
    setTimeout(() => {
      const idx = list.findIndex(r => r.id === id)
      if (idx !== -1) list.splice(idx, 1)
    }, 3000)
  })
}

// ── HTTP keepalive：每 8 分鐘 ping /health，防止 Render free tier sleep ──
let keepaliveTimer = null
function startKeepalive() {
  stopKeepalive()
  keepaliveTimer = setInterval(() => { fetch(`${SERVER_URL}/health`).catch(() => {}) }, 8 * 60 * 1000)
}
function stopKeepalive() {
  clearInterval(keepaliveTimer)
}

/**
 * @param {object} [callbacks]  頁面的畫面效果
 * @param {() => void} [callbacks.onJoined]  進房或重連完成
 * @param {({ currentRound, guesses }) => void} [callbacks.onRoundRevealed]
 * @param {(answer: string) => void} [callbacks.onAnswerAccepted]
 */
export function useKnowMe(callbacks = {}) {
  page = callbacks
  const { api, emit, room, store } = client.use()
  return {
    ...api,
    inviteLink: () => shareLink('know-me', `/room?id=${room.roomState.roomId}`), // 直接進房間頁，房號參數是 id
    setReady:       room.setReady,
    startGame:      () => emit('start_game'),
    selectTopic:    (topicId) => emit('select_topic', { topicId }),
    swapPreview:    () => emit('swap_question'),
    confirmPreview: () => emit('confirm_question'),
    submitAnswer:   (answer) => emit('submit_answer', { answer }),
    submitGuess(guess) {
      store.myCurrentGuess    = guess
      store.hasSubmittedGuess = true
      emit('submit_guess', { guess })
    },
    revealRound:    () => emit('reveal_round'),
    nextRound:      () => emit('next_round'),
    endGame:        () => emit('end_game'),
    restartGame:    () => emit('restart_game'),
    sendReaction:   (emoji) => emit('send_reaction', { emoji }),
  }
}
