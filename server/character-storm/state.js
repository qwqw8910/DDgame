'use strict';

// 默契字囊團 — 遊戲狀態與純函式（不碰 socket / DB）
// 房間／玩家清單與在線狀態由 RoomModule 管理，這裡的 players 只記 id/nickname/socketId/role/quota

const { normalizeAnswer, isAnswerCorrect, buildCollisions } = require('./filterLogic');
const spyLogic = require('./spy');
const { THEME_ALL } = require('./config');

// 還在猜這一題的階段
const ACTIVE_PHASES = ['round1', 'round1-result', 'round2', 'round2-result'];
const HINT_PHASES   = ['round1', 'round2'];
const ANSWER_PHASES = ['round1-result', 'round2-result'];

const createGame = () => ({
  status:              'waiting',   // waiting | playing | finished
  players:             [],
  currentGuesserIndex: 0,
  roundNumber:         0,
  guesserHistory:      [],
  guesserLeft:         false,
  currentWord:         null,
  usedWordIds:         [],          // 跨局保留（同房間連玩不重複）
  usedWords:           [],
  themePreference:     THEME_ALL,
  themeId:             null,
  roundPhase:          null,        // ACTIVE_PHASES | revealing | pool-exhausted
  round1Hints:         {},
  round2Hints:         {},
  symbolMap:           {},
  spyEnabled:          false,       // 開房選項，整個房間固定
  spy:                 spyLogic.createSpyState(),
  cachedRound1Result:  null,
  cachedRound2Result:  null,
  round2Pending:       false,       // 第一輪猜錯，正要進第二輪（重啟後才知道要接著進）
  timerEndsAt:         null,        // 目前階段（提示／作答）的截止時間（ms）
  _timerHandle:        null,
  _guesserOfflineHandle: null,
});

// 清掉這一局的進度（再來一局、回大廳共用）；用過的題目與主題保留
function resetProgress(game) {
  Object.assign(game, {
    roundPhase: null, guesserHistory: [], round2Pending: false,
    symbolMap: {}, round1Hints: {}, round2Hints: {},
    cachedRound1Result: null, cachedRound2Result: null,
  });
}

function resetToLobby(game) {
  resetProgress(game);
  Object.assign(game, {
    status: 'waiting', currentWord: null, currentGuesserIndex: 0, roundNumber: 0,
    guesserLeft: false, spy: spyLogic.createSpyState(),
  });
  for (const p of game.players) { p.role = null; p.quota = null; }
}

const isIdle = game => !game || game.status === 'waiting' || game.status === 'finished';
// 能不能入座：沒在玩，或剛揭曉、下一題還沒開始
const seatOpen = game => isIdle(game) || game.roundPhase === 'revealing';

const findPlayer  = (game, id) => game.players.find(p => p.id === id);
const providersOf = game => game.players.filter(p => p.role !== 'guesser');
const getCurrentGuesser = game => game.players[game.currentGuesserIndex] ?? null;
const hintRecordOf = game => (game.roundPhase === 'round2' ? game.round2Hints : game.round1Hints);

// 移除玩家。players 縮短後 currentGuesserIndex 必須跟著位移，否則猜題者會變成別人
function removePlayer(game, playerId) {
  const index = game.players.findIndex(p => p.id === playerId);
  if (index === -1) return;
  game.players.splice(index, 1);
  if (index <= game.currentGuesserIndex) game.currentGuesserIndex -= 1;
}

// A/B 判定（Bulls & Cows）
function calculateAB(word, guess) {
  const wChars = [...word];
  const gChars = [...guess];
  if (!gChars.length) return { a: 0, b: 0 };
  let a = 0;
  const wRem = [], gRem = [];
  for (let i = 0; i < wChars.length; i++) {
    if (i < gChars.length && wChars[i] === gChars[i]) { a++; }
    else { wRem.push(wChars[i]); if (i < gChars.length) gRem.push(gChars[i]); }
  }
  let b = 0;
  for (const gc of gRem) {
    const idx = wRem.indexOf(gc);
    if (idx !== -1) { b++; wRem.splice(idx, 1); }
  }
  return { a, b };
}

function judge(game, answer) {
  const word = game.currentWord?.word ?? '';
  return {
    correct: isAnswerCorrect(answer, word, game.currentWord?.aliases),
    ...calculateAB(normalizeAnswer(word), normalizeAnswer(answer)),
  };
}

// 組出某位玩家看到的輪結果（猜題者無原文；提示者的原文會依間諜遮擋客製）
function buildResultPayload(cache, player) {
  const base = {
    hints: cache.hints, symbolMap: cache.symbolMap, isRound2: cache.isRound2,
    wordLength: cache.wordLength, spyMask: cache.spyMask,
  };
  if (player.role === 'guesser') return base;
  return { ...base, hintsProvider: spyLogic.maskProviderHints(cache.hintsProvider, cache._rawMask, player.id) };
}

function collectCollisions(game) {
  const rounds = [game.cachedRound1Result, game.cachedRound2Result]
    .filter(Boolean).map(c => c.hintsProvider);
  return buildCollisions(rounds, game.symbolMap ?? {});
}

const wordPayload = game => ({
  word: game.currentWord?.word, category: game.currentWord?.category, author: game.currentWord?.author ?? null,
});

module.exports = {
  ACTIVE_PHASES, HINT_PHASES, ANSWER_PHASES,
  createGame, resetProgress, resetToLobby, isIdle, seatOpen,
  findPlayer, providersOf, getCurrentGuesser, hintRecordOf, removePlayer,
  judge, buildResultPayload, collectCollisions, wordPayload,
};
