'use strict';

// 狼人殺遊戲邏輯：白天：發言順序、投票與開票

const { config, ms } = require('./rules');
const { seatOf, aliveSeats, roleOf, kill } = require('./seats');

// ── 白天發言 ────────────────────────────────────────────────────
function beginSpeak(game, now) {
  const alive = aliveSeats(game).filter(s => !s.left).map(s => s.id);
  const k = alive.length ? (game.round - 1) % alive.length : 0;
  const order = [...alive.slice(k), ...alive.slice(0, k)];
  game.speak = { kind: 'speak', order, idx: 0 };
  game.phase = 'speak';
  startSpeaker(game, now, game.settings.speakSeconds);
}

// 從 idx 起找下一位還在場的發言者；沒有就回 false
function startSpeaker(game, now, seconds) {
  const sp = game.speak;
  while (sp.idx < sp.order.length) {
    const s = seatOf(game, sp.order[sp.idx]);
    if (s && !s.left && (s.alive || sp.kind === 'pk')) {
      game.endsAt = now + ms(seconds);
      return true;
    }
    sp.idx += 1;
  }
  return false;
}

// ── 投票 ────────────────────────────────────────────────────────
function beginVote(game, round, candidates, now) {
  game.vote = { round, candidates, votes: {} };
  game.phase = 'vote';
  game.endsAt = now + ms(config.voteSeconds);
}

function resolveVote(game, rng, now) {
  const { round, candidates, votes } = game.vote;
  const counts = {};
  for (const t of Object.values(votes)) if (t !== 'abstain') counts[t] = (counts[t] ?? 0) + 1;
  const entries = Object.entries(counts);
  const top = entries.length ? Math.max(...entries.map(([, c]) => c)) : 0;
  const tops = entries.filter(([, c]) => c === top).map(([id]) => id);

  const base = { round, votes: { ...votes }, counts };
  if (tops.length >= 2 && round === 1) {
    // 平票 → PK 發言
    game.lastVote = { ...base, tie: true, pkIds: tops, exiledId: null };
    game.log.push({ t: 'vote', day: game.round, ...game.lastVote });
    const order = game.seats.filter(s => tops.includes(s.id)).map(s => s.id);
    game.speak = { kind: 'pk', order, idx: 0, candidates: order };
    game.phase = 'pk';
    if (!startSpeaker(game, now, config.pkSeconds)) beginVote(game, 2, order, now);
    return;
  }

  const exiledId = tops.length === 1 ? tops[0] : null;
  game.lastVote = { ...base, tie: tops.length >= 2, pkIds: [], exiledId };
  game.log.push({ t: 'vote', day: game.round, ...game.lastVote });
  game.queue = [];
  if (exiledId) {
    kill(game, exiledId, 'exile');
    game.queue.push({ type: 'lastwords', id: exiledId });
    if (roleOf(game, exiledId) === 'hunter') game.queue.push({ type: 'hunter', id: exiledId });
  }
  game.after = 'night';
  game.phase = 'exile';
  game.endsAt = now + ms(config.exileSeconds);
  game.vote = null;
}

module.exports = {
  beginSpeak, startSpeaker, beginVote, resolveVote,
};
