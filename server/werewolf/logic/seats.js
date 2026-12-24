'use strict';

// 狼人殺遊戲邏輯：座位與目前行動者的查詢，以及出局

const { GameError } = require('../../lib/gameError');

// ── 查詢工具 ────────────────────────────────────────────────────
const seatOf = (game, id) => game.seats.find(s => s.id === id) ?? null;
const aliveSeats = game => game.seats.filter(s => s.alive);
const roleOf = (game, id) => seatOf(game, id)?.role ?? null;
const wolfSeats = game => game.seats.filter(s => s.role === 'wolf');

const currentStep = game => (game.phase === 'night' ? game.night.steps[game.night.idx] : null);

// 是否有存活、未離開的該步驟角色持有者
const holdersOf = (game, role) => game.seats.filter(s => s.role === role && s.alive && !s.left);

function targetAlive(game, id) {
  const t = seatOf(game, id);
  if (!t || !t.alive) throw new GameError('BAD_TARGET', '目標無效');
  return t;
}

function kill(game, id, cause) {
  const s = seatOf(game, id);
  if (!s || !s.alive) return null;
  s.alive = false;
  s.cause = cause;
  s.diedRound = game.round;
  return s;
}

const currentSpeakerId = game => (game.speak ? game.speak.order[game.speak.idx] ?? null : null);

function voterIds(game) {
  const v = game.vote;
  return aliveSeats(game)
    .filter(s => !s.left && !(v?.candidates ?? []).includes(s.id))
    .map(s => s.id);
}

module.exports = {
  seatOf, aliveSeats, roleOf, wolfSeats, currentStep, holdersOf, targetAlive, kill, currentSpeakerId, voterIds,
};
