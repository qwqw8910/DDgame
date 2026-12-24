'use strict';

// 狼人殺遊戲邏輯：勝負判定與結算

const { computeAwards } = require('../awards');
const { ROLES, isVillagerSide } = require('./rules');
const { aliveSeats } = require('./seats');

// ── 勝負 ────────────────────────────────────────────────────────
function checkWin(game) {
  const alive = aliveSeats(game);
  const wolves = alive.filter(s => s.role === 'wolf').length;
  if (wolves === 0) return { winner: 'good', reason: 'wolves-out' };
  if (game.winMode === 'city') {
    if (alive.filter(s => s.role !== 'wolf').length === 0) return { winner: 'wolf', reason: 'all-good-out' };
    return null;
  }
  const gods = alive.filter(s => ROLES[s.role].god).length;
  const villagers = alive.filter(s => isVillagerSide(s.role)).length;
  const hasGods = Object.entries(game.board).some(([r, n]) => ROLES[r].god && n > 0);
  if (hasGods && gods === 0) return { winner: 'wolf', reason: 'gods-out' };
  if (((game.board.villager ?? 0) + (game.board.prankster ?? 0)) > 0 && villagers === 0) return { winner: 'wolf', reason: 'villagers-out' };
  return null;
}

function finish(game, { winner, reason }) {
  game.phase = 'finished';
  game.endsAt = null;
  game.actorId = null;
  game.night = null;
  game.result = { winner, reason, awards: computeAwards(game, ROLES) };
  game.winnerIds = game.seats
    .filter(s => ROLES[s.role].team === winner && !s.left && !s.bot)
    .map(s => s.id);
}

// 結算用：預測統計（只列有猜過的人）與「最神算子」（猜中最多且至少 1 次）
function guessSummary(game) {
  const stats = Object.entries(game.guessStats)
    .filter(([, st]) => st.total > 0)
    .map(([id, st]) => ({ id, hits: st.hits, total: st.total }))
    .sort((a, b) => b.hits - a.hits || a.total - b.total);
  const top = stats.length ? stats[0].hits : 0;
  return { stats, bestIds: top > 0 ? stats.filter(x => x.hits === top).map(x => x.id) : [] };
}

module.exports = {
  checkWin, finish, guessSummary,
};
