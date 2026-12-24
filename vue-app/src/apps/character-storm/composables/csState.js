// 字元風暴的遊戲狀態欄位與倒數（房間/玩家清單以 roomState 為準）
import { THEME_ALL } from '../data/themes.js'

export const GAME_TIMER_SECONDS = 90 // 伺服器提示與作答階段皆為 90 秒

const noSpy = () => ({ isSpy: false, used: false, targetId: null })

// 換一題時要清掉的欄位
export const freshTurn = () => ({
  currentWord: null,
  // 提示
  round1Hints: [],
  round2Hints: [],
  round1HintsProvider: [],
  round2HintsProvider: [],
  symbolMap: {},
  submittedPlayerIds: [],
  wordLength: null,
  // 間諜：spy 只有本人會被告知 isSpy；spyMask 是被遮字的位置（公開），spyReveal 是揭曉後的原字
  spy: noSpy(),
  spyMask: null,        // { playerId, index }
  spyReveal: null,      // { playerId, index, char }
  // 猜題
  guessResult: null,
  round1GuessResult: null,
  guessAB: null,
  collisions: null,     // 揭曉後公布的撞字：[{ char, symbol, playerIds }]
  skipped: false,       // 猜題者離開／斷線，本題被跳過
  poolExhausted: false, // 題庫用完，等房主決定是否重複出題
})

export const freshGame = () => ({
  status: 'waiting',    // waiting | round1 | round1-result | round2 | round2-result | revealing | finished
  themePreference: THEME_ALL,
  myRole: null,         // 'guesser' | 'clue-2' | 'clue-4' | 'clue-6'
  myQuota: null,
  isGuesser: false,
  currentGuesserPlayerId: '',
  rolesById: {},        // { [playerId]: { role, quota } }
  timerRemaining: GAME_TIMER_SECONDS,
  reactions: {},        // 丟火/丟雞蛋：{ [playerId]: Array<{ id, emoji, fromPlayerId, x }> }
  ...freshTurn(),
})

// ── 倒數：伺服器只在階段開始／重連時送剩餘毫秒，這裡用本地時鐘算秒數 ──
export function createCountdown(store) {
  let endsAt = 0
  let ticker = null

  function tick() {
    store.timerRemaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
    if (store.timerRemaining === 0) stop()
  }
  // 停在目前秒數（猜題已送出等）
  function stop() {
    clearInterval(ticker)
    ticker = null
  }
  function start(remainingMs) {
    stop()
    endsAt = Date.now() + remainingMs
    tick()
    if (store.timerRemaining > 0) ticker = setInterval(tick, 250)
  }
  // 進入新階段：先顯示滿格，等伺服器的 cs:timer
  function reset() {
    stop()
    store.timerRemaining = GAME_TIMER_SECONDS
  }
  return { start, stop, reset }
}
