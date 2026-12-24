'use strict';

// 狼人殺遊戲邏輯：階段推進：事件佇列、玩家操作後往下走、中離、時間到

const { GameError } = require('../../lib/gameError');
const { PRANK_TEXT_MAX, config, ms } = require('./rules');
const { seatOf, targetAlive, kill, currentSpeakerId, voterIds } = require('./seats');
const { ensurePrank } = require('./prank');
const { checkWin, finish } = require('./result');
const { beginNight, endNightStep } = require('./night');
const { beginSpeak, startSpeaker, beginVote, resolveVote } = require('./day');

// 搗亂者在發牌階段指定對象與台詞（同時視為已確認身份）
function setPrank(game, playerId, { targetId, text } = {}, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'dealing') throw new GameError('BAD_PHASE', '現在不能指定台詞');
  const s = seatOf(game, playerId);
  if (!s || s.role !== 'prankster') throw new GameError('FORBIDDEN', '你不是搗亂者');
  const t = seatOf(game, targetId);
  if (!t || t.left || t.id === playerId) throw new GameError('BAD_TARGET', '請選一位其他玩家');
  const line = String(text ?? '').trim().slice(0, PRANK_TEXT_MAX);
  if (!line) throw new GameError('BAD_TEXT', '請輸入要對方說的話');
  game.prank = { prankId: playerId, targetId: t.id, text: line, verdicts: [], verdict: null };
  confirmRole(game, playerId, rng, now);
}

function confirmRole(game, playerId, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'dealing') return;
  const s = seatOf(game, playerId);
  if (!s) throw new GameError('NOT_PLAYER', '你不在這一局');
  if (s.role === 'prankster' && !game.prank) throw new GameError('NEED_PRANK', '請先指定對象並輸入台詞');
  s.confirmed = true;
  if (game.seats.every(x => x.confirmed || x.left)) advance(game, rng, now);
}

// ── 事件佇列（遺言、獵人開槍）───────────────────────────────────
function runQueue(game, rng = Math.random, now = Date.now()) {
  while (game.queue.length) {
    const item = game.queue.shift();
    const s = seatOf(game, item.id);
    if (!s || s.left) continue;
    game.actorId = item.id;
    if (item.type === 'lastwords') {
      game.phase = 'lastwords';
      game.endsAt = now + ms(config.lastWordsSeconds);
    } else {
      game.phase = 'hunter';
      game.endsAt = now + ms(config.hunterSeconds);
    }
    return;
  }
  game.actorId = null;
  const win = checkWin(game);
  if (win) { finish(game, win); return; }
  if (game.after === 'night') beginNight(game, rng, now);
  else beginSpeak(game, now);
}

function endLastWords(game, playerId, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'lastwords' || game.actorId !== playerId) throw new GameError('FORBIDDEN', '現在不是你的遺言時間');
  runQueue(game, rng, now);
}

function hunterShoot(game, playerId, targetId, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'hunter' || game.actorId !== playerId) throw new GameError('FORBIDDEN', '現在不是你開槍的時候');
  if (targetId) {
    const t = targetAlive(game, targetId);
    if (t.id === playerId) throw new GameError('BAD_TARGET', '不能射自己');
    kill(game, t.id, 'shot');
    game.log.push({ t: 'shot', round: game.round, hunterId: playerId, targetId: t.id });
  } else {
    game.log.push({ t: 'shot', round: game.round, hunterId: playerId, targetId: null });
  }
  runQueue(game, rng, now);
}

function endSpeech(game, playerId, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'speak' && game.phase !== 'pk') throw new GameError('BAD_PHASE', '現在不是發言時間');
  if (currentSpeakerId(game) !== playerId) throw new GameError('FORBIDDEN', '現在不是你發言');
  advance(game, rng, now);
}

// targetId：玩家 id 或 'abstain'
function castVote(game, playerId, targetId, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'vote') throw new GameError('BAD_PHASE', '現在不是投票時間');
  if (!voterIds(game).includes(playerId)) throw new GameError('FORBIDDEN', '你現在不能投票');
  if (targetId !== 'abstain') {
    const t = targetAlive(game, targetId);
    if (game.vote.candidates && !game.vote.candidates.includes(t.id)) {
      throw new GameError('BAD_TARGET', '只能投給 PK 的玩家');
    }
  }
  game.vote.votes[playerId] = targetId;
  if (voterIds(game).every(id => game.vote.votes[id])) advance(game, rng, now);
}

// ── 中離 ────────────────────────────────────────────────────────
// 主動離開 / 被踢：座位視為出局（不中止整局），並重新檢查勝負
function playerLeft(game, playerId, rng = Math.random, now = Date.now()) {
  if (game.phase === 'lobby' || game.phase === 'finished') return;
  const s = seatOf(game, playerId);
  if (!s || s.left) return;
  s.left = true;
  if (s.alive) { s.alive = false; s.cause = 'left'; s.diedRound = game.round; }
  if (game.night) delete game.night.marks[playerId];
  game.queue = game.queue.filter(q => q.id !== playerId);
  const win = checkWin(game);
  if (win) { finish(game, win); return; }
  // 正好輪到他：直接往下
  if (game.actorId === playerId && (game.phase === 'lastwords' || game.phase === 'hunter')) runQueue(game, rng, now);
  else if (currentSpeakerId(game) === playerId && (game.phase === 'speak' || game.phase === 'pk')) advance(game, rng, now);
  else if (game.phase === 'vote' && voterIds(game).every(id => game.vote.votes[id])) advance(game, rng, now);
}

// ── 階段推進（時間到 或 提早完成）─────────────────────────────────
function advance(game, rng = Math.random, now = Date.now()) {
  switch (game.phase) {
    case 'dealing':
      ensurePrank(game, rng);
      if (game.prank) {
        game.log.push({ t: 'prank', prankId: game.prank.prankId, targetId: game.prank.targetId, text: game.prank.text });
      }
      beginNight(game, rng, now);
      break;
    case 'night':
      endNightStep(game, rng, now);
      break;
    case 'dawn':
    case 'exile':
      runQueue(game, rng, now);
      break;
    case 'lastwords':
    case 'hunter':
      // 時間到：遺言直接結束、獵人視為放棄開槍
      if (game.phase === 'hunter') game.log.push({ t: 'shot', round: game.round, hunterId: game.actorId, targetId: null });
      runQueue(game, rng, now);
      break;
    case 'speak':
      game.speak.idx += 1;
      if (!startSpeaker(game, now, game.settings.speakSeconds)) beginVote(game, 1, null, now);
      break;
    case 'pk':
      game.speak.idx += 1;
      if (!startSpeaker(game, now, config.pkSeconds)) beginVote(game, 2, game.speak.candidates, now);
      break;
    case 'vote':
      resolveVote(game, rng, now);
      break;
    default:
      break;
  }
}

module.exports = {
  setPrank, confirmRole, endLastWords, hunterShoot, endSpeech, castVote, playerLeft, advance,
};
