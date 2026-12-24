'use strict';

// 劇本殺引擎 — 投票與結算

const { GameError, scriptOf, roleDef, roleOfPlayer, isPlayer } = require('./state');

function requireSuspect(game, roleId) {
  const r = roleDef(game, roleId);
  if (!r || !r.suspect) throw new GameError('BAD_TARGET', '只能投給嫌疑人');
}

function castPoll(game, pid, roleId) {
  if (!isPlayer(game, pid)) throw new GameError('NOT_PLAYER', '只有玩家可以投票');
  if (game.phase !== 'act' || game.step !== 'poll') throw new GameError('BAD_PHASE', '現在不是階段投票');
  requireSuspect(game, roleId);
  (game.polls[game.actIndex] ??= {})[pid] = roleId;
}

function castVote(game, pid, roleId) {
  if (!isPlayer(game, pid)) throw new GameError('NOT_PLAYER', '只有玩家可以投票');
  if (game.phase !== 'vote') throw new GameError('BAD_PHASE', '現在不是最終投票');
  requireSuspect(game, roleId);
  game.votes[pid] = roleId;
}

// 階段投票／最終投票：在線玩家都投了嗎？
function allVoted(game, onlineIds, ballots) {
  const online = onlineIds.filter(id => isPlayer(game, id));
  return online.length > 0 && online.every(id => ballots?.[id]);
}

// 結算：加權計票；最高票唯一且是兇手 → 好人勝，其餘（含平票）依 finalVote.tie
function finish(game) {
  const script = scriptOf(game);
  const tally = {};
  for (const [pid, roleId] of Object.entries(game.votes)) {
    const w = roleOfPlayer(game, pid)?.voteWeight ?? 1;
    tally[roleId] = (tally[roleId] ?? 0) + w;
  }
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter(r => tally[r] === max && max > 0);
  const killer = script.roles.find(r => r.faction === 'killer');
  const accused = top.length === 1 ? top[0] : null;
  const goodWins = accused === killer.id;
  game.phase = 'reveal';
  game.step = null;
  game.endsAt = null;
  game.ready = {};
  game.result = {
    winner: goodWins ? 'good' : 'killer',
    tally,
    accused,
    tie: top.length > 1,
    killerRoleId: killer.id,
  };
}

function winnerIds(game) {
  if (!game.result) return [];
  const wantKiller = game.result.winner === 'killer';
  return Object.entries(game.roleOf)
    .filter(([pid]) => (roleOfPlayer(game, pid).faction === 'killer') === wantKiller)
    .map(([pid]) => pid);
}

module.exports = { castPoll, castVote, allVoted, finish, winnerIds };
