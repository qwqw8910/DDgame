'use strict';

// 接句模式：依順序輪流，每人一次接 3 個字；寫的人只看得到上一段（盲接）。全部接完進入 voting，
// 揭曉整段話，參與者對別人的每一段按讚或大便；房主公布（或時間到）後 finished。

const {
  GameError, SEGMENT_LEN, SEGMENT_PUNCT, TURN_GRACE_MS, VOTE_SECONDS, VOTES, RELAY_MAX_SEGMENTS,
  requireNow, participantsOf, assertPhase, assertParticipant,
} = require('./core');
const { finishGame } = require('./result');

// 回傳可顯示的一段（去空白、全形英數轉半形、半形標點轉全形）；不合規回傳 null
function normalizeSegment(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.replace(/\s+/g, '')
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/,/g, '，').replace(/\?/g, '？').replace(/!/g, '！').replace(/~/g, '～');
  const chars = [...s];
  const body = chars.filter(c => !SEGMENT_PUNCT.includes(c));
  if (body.length !== SEGMENT_LEN || chars.length > SEGMENT_LEN * 2) return null;
  if (!body.every(c => /^[一-鿿A-Za-z0-9]$/.test(c))) return null;
  return s;
}

function startRelay(game, playerIds, { now, rng, themes }) {
  if (!Array.isArray(themes) || !themes.length) throw new GameError('NO_PROMPTS', '沒有可用的主題');
  // 順序打亂，不讓房主永遠第一個
  const order = [...playerIds];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  game.activeIds = [...playerIds];
  game.leftIds = [];
  game.scores = Object.fromEntries(playerIds.map(id => [id, 0]));
  game.lones = {};
  game.relay = {
    theme: themes[Math.floor(rng() * themes.length)],
    order,
    total: Math.min(playerIds.length * game.options.laps, RELAY_MAX_SEGMENTS),
    cursor: 0,         // 目前輪到 order 中的第幾位
    segments: [],      // { by, text, ms, timeout }
    votes: {},         // voterId → { segmentIndex → 'up' | 'poop' }
    turnStartedAt: now,
    turnEndsAt: now + game.options.turnSeconds * 1000,
    voteEndsAt: null,
  };
  game.phase = 'relay';
  return game;
}

// 游標往後找下一位還在場的人（循環）；找不到就維持原值
function advanceCursor(game) {
  const r = game.relay;
  for (let step = 1; step <= r.order.length; step++) {
    const i = (r.cursor + step) % r.order.length;
    if (!game.leftIds.includes(r.order[i])) { r.cursor = i; return; }
  }
}

// 目前輪到誰：游標指到的人（離開時游標會往後找下一位在場者）
function relayWriter(game) {
  const r = game.relay;
  if (!r || game.phase !== 'relay') return null;
  return r.order[r.cursor] ?? null;
}

// 還要再幾棒才輪到某人：0 = 現在就是；null = 剩下的段數內輪不到
function turnsUntil(game, playerId) {
  const r = game.relay;
  if (!r || game.phase !== 'relay') return null;
  const present = [...r.order.slice(r.cursor), ...r.order.slice(0, r.cursor)].filter(id => !game.leftIds.includes(id));
  if (!present.length) return null;
  const remain = r.total - r.segments.length;
  for (let k = 0; k < remain; k++) if (present[k % present.length] === playerId) return k;
  return null;
}

// 縮短目前這一棒（輪到的人斷線時只等一小段）；剩餘時間已經更短就不動
function shortenTurn(game, now, ms) {
  const r = game.relay;
  if (!r || game.phase !== 'relay' || r.turnEndsAt - now <= ms) return false;
  r.turnEndsAt = now + ms;
  return true;
}

function pushSegment(game, seg, now) {
  const r = game.relay;
  r.segments.push(seg);
  if (r.segments.length >= r.total) {
    game.phase = 'voting';
    r.turnEndsAt = null;
    r.voteEndsAt = now + (VOTE_SECONDS + Math.ceil(r.total * 0.6)) * 1000;
    return { done: true };
  }
  advanceCursor(game);
  r.turnStartedAt = now;
  r.turnEndsAt = now + game.options.turnSeconds * 1000;
  return { done: false };
}

function submitSegment(game, playerId, raw, { now } = {}) {
  assertPhase(game, 'relay');
  requireNow(now);
  assertParticipant(game, playerId);
  if (relayWriter(game) !== playerId) throw new GameError('NOT_YOUR_TURN', '還沒輪到你');
  if (now > game.relay.turnEndsAt + TURN_GRACE_MS) throw new GameError('TIME_UP', '時間到了');
  const text = normalizeSegment(raw);
  if (!text) throw new GameError('BAD_SEGMENT', `請剛好寫 ${SEGMENT_LEN} 個字（標點不算）`);
  return pushSegment(game, { by: playerId, text, ms: Math.max(0, now - game.relay.turnStartedAt), timeout: false }, now);
}

// 時間到沒寫：記成「卡住」，換下一位
function timeoutTurn(game, { now } = {}) {
  assertPhase(game, 'relay');
  requireNow(now);
  if (now < game.relay.turnEndsAt + TURN_GRACE_MS) throw new GameError('TOO_EARLY', '還在倒數');
  return pushSegment(game, { by: relayWriter(game), text: '', ms: null, timeout: true }, now);
}

// 對別人的某一段投「讚」或「大便」，value 為 null 代表收回
function voteSegment(game, voterId, index, value) {
  assertPhase(game, 'voting');
  assertParticipant(game, voterId);
  const seg = Number.isInteger(index) ? game.relay.segments[index] : null;
  if (!seg) throw new GameError('BAD_TARGET', '沒有這一段');
  if (seg.timeout) throw new GameError('BAD_TARGET', '卡住的段落不能投');
  if (seg.by === voterId) throw new GameError('BAD_TARGET', '不能投自己寫的');
  if (value !== null && !VOTES.includes(value)) throw new GameError('BAD_VOTE', '只能按讚或大便');
  const mine = (game.relay.votes[voterId] ??= {});
  if (value === null) delete mine[index];
  else mine[index] = value;
}

function endVoting(game) {
  assertPhase(game, 'voting');
  finishGame(game, 'complete');
  return game.result;
}

// 接句中有人離開
function leaveRelay(game, playerId, now) {
  const wasWriter = relayWriter(game) === playerId;
  game.leftIds.push(playerId);
  // 只有輪到的人離開才換人並重新計時；其他人離開不影響目前這一棒
  if (wasWriter) {
    advanceCursor(game);
    game.relay.turnStartedAt = now;
    game.relay.turnEndsAt = now + game.options.turnSeconds * 1000;
  }
  return { changed: true, remaining: participantsOf(game).length, allSubmitted: false, writerChanged: wasWriter };
}

module.exports = { normalizeSegment, startRelay, relayWriter, turnsUntil, shortenTurn, submitSegment, timeoutTurn, voteSegment, endVoting, leaveRelay };
