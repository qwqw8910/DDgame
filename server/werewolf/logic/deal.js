'use strict';

// 狼人殺遊戲邏輯：開局發牌

const { GameError } = require('../../lib/gameError');
const { shuffle } = require('../../lib/shuffle');
const { BOARDS, config, ms } = require('./rules');
const { blankGame, ensureLook } = require('./lobby');

function winModeFor(settings, size) {
  if (settings.winMode === 'edge' || settings.winMode === 'city') return settings.winMode;
  return size <= 6 ? 'city' : 'edge';
}

// ── 開局 ────────────────────────────────────────────────────────
function startGame(game, humans, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲已經開始');
  const players = [
    ...humans.map(h => ({ id: h.id, nickname: h.nickname, bot: false })),
    ...game.bots.map(b => ({ id: b.id, nickname: b.nickname, bot: true })),
  ];
  const size = players.length;
  const board = BOARDS[size];
  if (!board) throw new GameError('BAD_COUNT', `人數需為 6～12 人（目前 ${size} 人）`);

  players.forEach((p, i) => ensureLook(game, p.id, i));
  const roles = shuffle(Object.entries(board).flatMap(([r, n]) => Array(n).fill(r)), rng);
  const order = shuffle(players, rng);

  Object.assign(game, blankGame());
  game.gameNo += 1;
  game.board = { ...board };
  game.winMode = winModeFor(game.settings, size);
  game.seats = order.map((p, i) => ({
    id: p.id, nickname: p.nickname, bot: p.bot, seatNo: i + 1, role: roles[i],
    alive: true, left: false, cause: null, diedRound: null, confirmed: p.bot,
    look: { ...game.looks[p.id] },
  }));
  game.phase = 'dealing';
  game.endsAt = now + ms(config.dealingSeconds + (board.prankster ? config.prankExtraSeconds : 0));
}

module.exports = {
  winModeFor, startGame,
};
