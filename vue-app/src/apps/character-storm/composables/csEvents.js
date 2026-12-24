// 字元風暴的 cs:* 事件 → 更新遊戲狀態
import { freshGame, freshTurn } from './csState.js'
import { rememberWordId } from '../data/seenWords.js'

const REVEAL_DELAY_MS = 5000 // 判定卡播完才切到揭曉畫面

/**
 * @param {object} ctx
 * @param {object} ctx.store      遊戲狀態
 * @param {object} ctx.countdown  createCountdown(store)
 * @param {() => string} ctx.myId  自己的 playerId
 * @param {(result) => void} ctx.onGuessResult  收到判定時（頁面播判定卡）
 */
export function createCsEvents({ store, countdown, myId, onGuessResult }) {
  let revealTimer = null
  function cancelReveal() {
    clearTimeout(revealTimer)
    revealTimer = null
  }

  // 把事件帶來的 role/quota 寫進 rolesById；同步目前猜題者與自己的角色
  function applyRoles(players) {
    if (!Array.isArray(players) || !players.length) return
    for (const p of players) {
      if (p?.id) store.rolesById[p.id] = { role: p.role ?? null, quota: p.quota ?? null }
    }
    const guesser = players.find(p => p.role === 'guesser')
    if (guesser) store.currentGuesserPlayerId = guesser.id
    const me = players.find(p => p.id === myId())
    if (!me) return
    store.myRole    = me.role  ?? store.myRole
    store.myQuota   = me.quota ?? store.myQuota
    store.isGuesser = me.role === 'guesser'
  }

  // 一輪提示結束，進入作答
  function applyRoundResult(round, { hints, hintsProvider, symbolMap, wordLength }) {
    Object.assign(store, {
      [`round${round}Hints`]: hints,
      [`round${round}HintsProvider`]: hintsProvider ?? [],
      symbolMap,
      status: `round${round}-result`,
      submittedPlayerIds: [],
      wordLength: wordLength ?? null,
    })
    countdown.reset()
  }

  function applyGuessResult({ correct, answer, word, author, wasRound2, a, b, spyReveal, collisions, skipped }) {
    cancelReveal()
    countdown.stop()
    if (spyReveal) store.spyReveal = spyReveal
    store.collisions  = collisions ?? null
    store.skipped     = !!skipped
    store.guessResult = { correct, answer }
    store.guessAB     = (a !== undefined) ? { a, b } : null
    if (word) store.currentWord = { word, author: author ?? null }
    if (!wasRound2) store.round1GuessResult = { correct, answer: answer || '', a: a ?? 0, b: b ?? 0 }
    onGuessResult({ correct, answer, a: a ?? 0, b: b ?? 0, isFinal: wasRound2 })
    if (!correct && !wasRound2) return
    revealTimer = setTimeout(() => {
      revealTimer = null
      store.status = 'revealing'
      if (word) store.currentWord = { word, author: author ?? null }
    }, REVEAL_DELAY_MS)
  }

  function showReaction({ fromPlayerId, toPlayerId, emoji }) {
    const id = Date.now() + Math.random()
    const x = (Math.random() * 60 + 20).toFixed(1) + '%'
    ;(store.reactions[toPlayerId] ??= []).push({ id, emoji, fromPlayerId, x })
    setTimeout(() => {
      const list = store.reactions[toPlayerId]
      if (list) store.reactions[toPlayerId] = list.filter(r => r.id !== id)
    }, 2500)
  }

  function register(socket) {
    // 角色分配（與 room:join-ack 分開，可能在遊戲開始後送出）
    socket.on('cs:role-assigned', ({ role, quota }) => {
      Object.assign(store, { myRole: role, myQuota: quota, isGuesser: role === 'guesser' })
      if (myId()) store.rolesById[myId()] = { role, quota }
    })
    // 題目（提示者才收到）
    socket.on('cs:word-revealed', ({ word, category, author }) => { store.currentWord = { word, category, author } })
    socket.on('cs:word-used', ({ id }) => rememberWordId(id))
    // 間諜身分（只對本人 isSpy:true；其他人收到 isSpy:false）
    socket.on('cs:spy-role', ({ isSpy, used, targetId }) => {
      store.spy = { isSpy: !!isSpy, used: !!used, targetId: targetId ?? null }
    })
    socket.on('cs:hint-progress', ({ submittedIds }) => { store.submittedPlayerIds = submittedIds })

    // 倒數（提示階段與作答階段共用）
    socket.on('cs:timer', ({ remainingMs }) => {
      store.poolExhausted = false
      countdown.start(remainingMs ?? 0)
    })
    // 題庫用完：等房主選擇重複出題或結束
    socket.on('cs:pool-exhausted', () => {
      countdown.stop()
      store.poolExhausted = true
    })

    socket.on('cs:round1-start', ({ players }) => {
      applyRoles(players)
      Object.assign(store, freshTurn(), { status: 'round1' })
      countdown.reset()
    })
    socket.on('cs:round1-result', (result) => {
      store.spyMask = result.spyMask ?? null
      applyRoundResult(1, result)
    })
    socket.on('cs:round2-start', ({ players }) => {
      cancelReveal()
      applyRoles(players)
      store.status = 'round2'
      store.submittedPlayerIds = []
      countdown.reset()
    })
    socket.on('cs:round2-result', result => applyRoundResult(2, result))
    socket.on('cs:guess-result', applyGuessResult)
    socket.on('cs:finished', () => {
      countdown.stop()
      store.status = 'finished'
    })

    // 重新一局：回到等待大廳（保留主題選擇）
    socket.on('cs:lobby-reset', () => {
      cancelReveal()
      countdown.stop()
      Object.assign(store, freshGame(), { themePreference: store.themePreference, error: '', errorCode: '' })
    })
    socket.on('cs:theme-changed', ({ themePreference }) => { store.themePreference = themePreference })
    socket.on('cs:react', showReaction)
  }

  return { register, applyRoles, cancelReveal }
}
