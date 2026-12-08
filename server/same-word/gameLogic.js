'use strict';

// ================================================================
//  同詞相遇（same-word）— 純遊戲邏輯（不碰 socket / DB / 計時器，方便單元測試）
//
//  規格：docs/same-word-spec.md（v4：題目驅動 + 終局收斂；另有接龍模式）
//  - 前 N 輪（prompt）：每輪一個題目，所有人同時寫一個詞、同時揭曉；
//    詞「正規化後完全相同」才算同詞。同詞組有 k 人，組內每人得 k-1 分；全員同詞再各加 3 分
//  - 終局（converge，可關）：全員合作，看上一輪的詞往中間靠攏，最多 3 次；
//    第幾次全員同詞，全場各得 6／4／2 分，失敗不扣分
//  - 接龍模式（mode='chain'）：固定 6 輪，只有第 1 輪給題目，之後以上一輪大家的詞為線索，
//    前面出現過的詞不能再寫；每輪計分同上，全員同詞即加分並提早結束
//  - 接句模式（mode='relay'）：依順序輪流接「三個字」，寫的人只看得到上一段；接完揭曉整段話，
//    大家對別人的每一段按讚或大便，最後頒獎（不計分、不算默契）
//  - 兩兩默契 = 計分輪中兩人寫出相同詞的比例（終局不計）
//  - rng 與 now 由呼叫端注入；自動前進的計時由 index.js 負責（本檔只存 autoNextAt）
//  - 實作在 logic/（core、prompts、chain、relay、result、view）；本檔是對外入口，只放跨模式的分派
//  - 函式直接修改傳入的 game 物件；違規丟 GameError
//  - buildView(game, viewerId) 只回傳該觀看者有權看到的內容（書寫階段絕不下發別人的詞）
// ================================================================

const core = require('./logic/core');
const prompts = require('./logic/prompts');
const relay = require('./logic/relay');
const { pairStats, buildResult, finishGame } = require('./logic/result');
const { buildView } = require('./logic/view');

const {
  GameError, MIN_PLAYERS, MAX_PLAYERS, requireNow, participantsOf, isRelay, allSubmitted, assertPhase,
} = core;

// ── 跨模式分派 ──────────────────────────────────────────────────
function startGame(game, playerIds, { now, rng = Math.random, prompts: bank = null, themes = null } = {}) {
  assertPhase(game, 'waiting');
  requireNow(now);
  if (!Array.isArray(playerIds) || new Set(playerIds).size !== playerIds.length) throw new GameError('BAD_PLAYERS', '玩家名單不正確');
  if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
    throw new GameError('BAD_PLAYERS', `需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 位玩家`);
  }
  if (isRelay(game)) return relay.startRelay(game, playerIds, { now, rng, themes });
  return prompts.startPrompts(game, playerIds, { now, rng, prompts: bank });
}

// 房主提前結算：書寫中的本輪作廢
function finishNow(game) {
  assertPhase(game, 'writing', 'revealed', 'relay', 'voting');
  finishGame(game, 'host');
  return game.result;
}

// 玩家中途離開：之後的輪次從所有計算中排除，已得分數保留
function leavePlayer(game, playerId, { now = Date.now() } = {}) {
  if (!['writing', 'revealed', 'relay', 'voting'].includes(game.phase)) return { changed: false };
  if (!game.activeIds.includes(playerId) || game.leftIds.includes(playerId)) return { changed: false };
  if (game.phase === 'relay') return relay.leaveRelay(game, playerId, now);
  game.leftIds.push(playerId);
  delete game.pending[playerId];
  const remaining = participantsOf(game).length;
  return { changed: true, remaining, allSubmitted: game.phase === 'writing' && remaining > 0 && allSubmitted(game) };
}

module.exports = {
  GameError,
  MIN_PLAYERS, MAX_PLAYERS,
  WORD_MAX_LEN: core.WORD_MAX_LEN, TOP_PAIRS: core.TOP_PAIRS, ALL_SAME_BONUS: core.ALL_SAME_BONUS,
  CONVERGE_POINTS: core.CONVERGE_POINTS, CONVERGE_MAX: core.CONVERGE_MAX, REACTIONS: core.REACTIONS,
  DEFAULT_OPTIONS: core.DEFAULT_OPTIONS, CHEMISTRY_TIERS: core.CHEMISTRY_TIERS, MODES: core.MODES,
  CHAIN_ROUNDS: core.CHAIN_ROUNDS, SEGMENT_LEN: core.SEGMENT_LEN, TURN_GRACE_MS: core.TURN_GRACE_MS, VOTE_SECONDS: core.VOTE_SECONDS,
  RELAY_MAX_SEGMENTS: core.RELAY_MAX_SEGMENTS, OFFLINE_GRACE_MS: core.OFFLINE_GRACE_MS, OFFLINE_TURN_MS: core.OFFLINE_TURN_MS,
  normalizeSegment: relay.normalizeSegment, relayWriter: relay.relayWriter, turnsUntil: relay.turnsUntil, shortenTurn: relay.shortenTurn, submitSegment: relay.submitSegment,
  timeoutTurn: relay.timeoutTurn, voteSegment: relay.voteSegment, endVoting: relay.endVoting,
  normalizeWord: core.normalizeWord, wordKey: core.wordKey, tierForValue: core.tierForValue,
  resolveOptions: core.resolveOptions, drawPrompts: prompts.drawPrompts,
  createGame: core.createGame, resetGame: core.resetGame, startGame,
  submitWord: prompts.submitWord, shortenWriting: prompts.shortenWriting, settleRound: prompts.settleRound, react: prompts.react, nextRound: prompts.nextRound,
  finishNow, leavePlayer,
  participantsOf, pairStats, nextStep: prompts.nextStep, buildResult, buildView,
};
