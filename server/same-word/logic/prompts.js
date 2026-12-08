'use strict';

// 題目輪與終局：抽題、書寫、揭曉計分、表情反應、前進（接龍模式共用這套流程）

const {
  GameError, MIN_PLAYERS, ALL_SAME_BONUS, CONVERGE_POINTS, CONVERGE_MAX, REACTIONS,
  requireNow, pairKey, normalizeWord, wordKey, participantsOf, isChain, allSubmitted, assertPhase, assertParticipant,
} = require('./core');
const { usedKeys, nextChainStep } = require('./chain');
const { finishGame } = require('./result');

// Fisher–Yates 抽 n 題，不重複；題庫不足時循環補足
function drawPrompts(bank, n, rng = Math.random) {
  const pool = [...bank];
  const out = [];
  while (out.length < n) {
    if (!pool.length) pool.push(...bank);
    out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return out;
}

// 揭曉後下一步：'prompt'（下一個題目）／'chain'（接龍下一輪）／'converge'（開始或繼續終局）／null（結束）
function nextStep(game) {
  if (isChain(game)) return nextChainStep(game);
  if (game.kind === 'prompt') {
    if (game.promptIndex < game.options.rounds) return 'prompt';
    return game.options.converge && participantsOf(game).length >= MIN_PLAYERS ? 'converge' : null;
  }
  if (game.converge?.success) return null;
  return game.attempt < CONVERGE_MAX ? 'converge' : null;
}

function startPrompts(game, playerIds, { now, rng, prompts }) {
  if (!Array.isArray(prompts) || !prompts.length) throw new GameError('NO_PROMPTS', '沒有可用的題目');
  game.prompts = drawPrompts(prompts, isChain(game) ? 1 : game.options.rounds, rng);
  game.activeIds = [...playerIds];
  game.leftIds = [];
  game.scores = Object.fromEntries(playerIds.map(id => [id, 0]));
  game.lones = Object.fromEntries(playerIds.map(id => [id, 0]));
  beginRound(game, 'prompt', now);
  return game;
}

function beginRound(game, kind, now) {
  game.round += 1;
  game.kind = kind;
  if (kind === 'prompt' || kind === 'chain') {
    game.promptIndex += 1;
    game.prompt = kind === 'prompt' ? game.prompts[game.promptIndex - 1] : null;
  } else {
    game.attempt += 1;
    game.prompt = null;
  }
  game.pending = {};
  game.autoNextAt = null;
  game.phase = 'writing';
  game.roundEndsAt = now + game.options.timerSeconds * 1000;
}

// 送出（可覆蓋，直到揭曉）。回傳是否全員已送出，由 index.js 決定何時 settleRound
function submitWord(game, playerId, rawWord, { now } = {}) {
  assertPhase(game, 'writing');
  requireNow(now);
  assertParticipant(game, playerId);
  if (now > game.roundEndsAt) throw new GameError('TIME_UP', '時間到了');
  const word = normalizeWord(rawWord);
  if (!word) throw new GameError('BAD_WORD', '請輸入中文、英文或數字（1–12 字）');
  if (game.kind === 'chain' && usedKeys(game).has(wordKey(word))) throw new GameError('WORD_USED', '這個詞前面用過了，換一個吧');
  game.pending[playerId] = word;
  return { allSubmitted: allSubmitted(game) };
}

// 書寫中有人斷線、在線者都送出了：把截止時間縮到 now + ms（剩餘更短就不動）。回傳是否有縮短
function shortenWriting(game, now, ms) {
  if (game.phase !== 'writing' || game.roundEndsAt - now <= ms) return false;
  game.roundEndsAt = now + ms;
  return true;
}

// 揭曉本輪：全員已送出或時間已到才可呼叫。未送出者視為空白，空白不與任何詞相同
function settleRound(game, { now } = {}) {
  assertPhase(game, 'writing');
  requireNow(now);
  if (now < game.roundEndsAt && !allSubmitted(game)) throw new GameError('TOO_EARLY', '還有人在寫');

  const ids = participantsOf(game);
  const words = {};
  const byKey = new Map();
  for (const id of ids) {
    words[id] = game.pending[id] ?? '';
    if (!words[id]) continue;
    const k = wordKey(words[id]);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(id);
  }
  const groups = [...byKey.values()];
  const allSame = ids.length >= MIN_PLAYERS && groups.length === 1 && groups[0].length === ids.length;

  const points = Object.fromEntries(ids.map(id => [id, 0]));
  let lone = [];

  if (game.kind === 'prompt' || game.kind === 'chain') {
    for (const members of groups) {
      for (const id of members) points[id] += members.length - 1;
      for (let i = 0; i < members.length; i++) {
        for (let j = i + 1; j < members.length; j++) {
          const key = pairKey(members[i], members[j]);
          game.matches[key] = (game.matches[key] ?? 0) + 1;
        }
      }
    }
    if (allSame) {
      for (const id of ids) points[id] += ALL_SAME_BONUS;
      if (game.kind === 'chain') game.allSameAt = game.promptIndex;
    }
    // 兩人局只有「配不配」，不頒唯一徽章
    if (ids.length >= 3) lone = groups.filter(g => g.length === 1).map(g => g[0]);
    for (const id of lone) game.lones[id] = (game.lones[id] ?? 0) + 1;
    game.promptsDone += 1;
  } else if (allSame) {
    const bonus = CONVERGE_POINTS[game.attempt - 1] ?? 0;
    for (const id of ids) points[id] += bonus;
    game.converge = { success: true, attempt: game.attempt };
  } else if (game.attempt >= CONVERGE_MAX) {
    game.converge = { success: false, attempt: game.attempt };
  }

  for (const id of ids) game.scores[id] = (game.scores[id] ?? 0) + points[id];

  const record = {
    kind: game.kind,
    prompt: game.prompt,
    attempt: game.kind === 'converge' ? game.attempt : 0,
    words,
    groups,
    allSame,
    points,
    lone,
    reactions: {},   // voterId → { targetId → emoji }
  };
  game.rounds.push(record);
  game.pending = {};
  game.phase = 'revealed';
  game.autoNextAt = now + game.options.revealSeconds * 1000;
  return record;
}

// 揭曉時的表情反應：對別人的詞貼一個 emoji，emoji 為 null 代表收回
function react(game, voterId, targetId, emoji) {
  assertPhase(game, 'revealed');
  assertParticipant(game, voterId);
  const round = game.rounds[game.rounds.length - 1];
  if (!round.words[voterId]) throw new GameError('NO_WORD', '你這輪沒有送出詞');
  if (targetId === voterId) throw new GameError('BAD_TARGET', '不能對自己的詞反應');
  if (game.leftIds.includes(targetId) || !round.words[targetId]) throw new GameError('BAD_TARGET', '不能對這個人反應');
  if (emoji !== null && !REACTIONS.includes(emoji)) throw new GameError('BAD_REACTION', '不支援這個表情');
  const mine = (round.reactions[voterId] ??= {});
  if (emoji === null) delete mine[targetId];
  else mine[targetId] = emoji;
  return round;
}

// 揭曉後前進：該結束就產生結算，否則開下一輪。結束判定以此刻狀態重算（揭曉期間有人離開也會反映）
function nextRound(game, { now } = {}) {
  assertPhase(game, 'revealed');
  requireNow(now);
  const step = nextStep(game);
  if (!step) {
    finishGame(game, 'complete');
    return { finished: true };
  }
  beginRound(game, step, now);
  return { finished: false, kind: step };
}

module.exports = { drawPrompts, nextStep, startPrompts, submitWord, shortenWriting, settleRound, react, nextRound };
