'use strict';

// 劇本殺引擎 — 大廳：選劇本、電腦玩家、開局分配角色、回大廳

const { shuffle } = require('../../lib/shuffle');
const S = require('../scripts');
const { GameError, emptyRound, scriptOf } = require('./state');

function selectScript(game, scriptId) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲開始後不能換劇本');
  if (!S.getScript(scriptId)) throw new GameError('NO_SCRIPT', '找不到這本劇本');
  game.scriptId = scriptId;
}

// 主持人：房主不參加遊戲。設成 null 就是大家都參加
function setGm(game, playerId) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲開始後不能改主持人');
  game.gmId = playerId ?? null;
}

// 要佔座位的人（扣掉主持人）
const seatedIds = (game, playerIds) => playerIds.filter(id => id !== game.gmId);

function startGame(game, playerIds, now = Date.now(), rng = Math.random, botIds = []) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲已經開始了');
  const script = scriptOf(game);
  const need = script.roles.length;
  if (playerIds.length + botIds.length !== need) {
    throw new GameError('PLAYER_COUNT', `這本劇本需要 ${need} 人，目前 ${playerIds.length + botIds.length} 人`);
  }
  Object.assign(game, emptyRound());
  game.bots = [...botIds];
  playerIds = [...playerIds, ...botIds];
  const roles = shuffle(script.roles.map(r => r.id), rng);
  playerIds.forEach((pid, i) => {
    game.roleOf[pid] = roles[i];
    game.playerOf[roles[i]] = pid;
  });
  game.gameNo += 1;
  game.phase = 'reading';
  game.ready = {};
  game.endsAt = null;
  void now;
}

// 大廳的電腦玩家：設成 count 位（上限 = 劇本人數 − 真人數）。id 固定 bot-1、bot-2…
function setLobbyBots(game, count, humanCount) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲開始後不能改電腦玩家');
  const max = Math.max(0, scriptOf(game).roles.length - humanCount);
  const n = Math.min(max, Math.max(0, Math.floor(Number(count)) || 0));
  game.lobbyBots = Array.from({ length: n }, (_, i) => `bot-${i + 1}`);
  return game.lobbyBots;
}

// 換劇本或有人入座後，電腦超出空位就從後面拿掉
function trimLobbyBots(game, humanCount) {
  return setLobbyBots(game, game.lobbyBots.length, humanCount);
}

function resetToLobby(game) {
  Object.assign(game, { phase: 'lobby' }, emptyRound());
}

module.exports = { selectScript, setGm, seatedIds, startGame, setLobbyBots, trimLobbyBots, resetToLobby };
