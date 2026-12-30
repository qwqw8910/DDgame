'use strict';

// ================================================================
//  階段推進（純函式，不碰 socket 與計時器）
//
//  waiting → outer（好幾輪，全員各畫一塊外圍）→ center（每人補自己那張的正中央）
//          → reveal → vote → result ─還有圖→ reveal
//                                  └─沒有了→ finished → waiting
//
//  作畫階段：tasks = { 玩家: { image, cell } }，submitted = 已送出的玩家
//  images[i]：{ topic, owner, layout, todo, cells: { 塊: { by, ops } }, votes, dropped }
// ================================================================

const { GameError } = require('../../lib/gameError');
const { shuffle } = require('../../lib/shuffle');
const C = require('../config');
const { cutImage, assignRound } = require('./assign');
const { cleanOps } = require('./ops');
const { castVote, hasVotedAll } = require('./votes');

const DRAWING = ['outer', 'center'];
const isDrawing = game => DRAWING.includes(game.phase);
const isIdle = game => game.phase === 'waiting' || game.phase === 'finished';

const createGame = () => ({
  phase: 'waiting',
  gameId: 0,       // 每開一場加 1，前端用來分辨收到的圖是不是這一場的
  options: { layout: 'grid', speed: 'normal', mode: 'random', photoIds: [] },
  playerIds: [],   // 還在玩的人
  images: [],
  imageIndex: 0,   // 正在揭曉第幾張
  round: 0,        // 作畫第幾輪，從 1 開始；最後一輪是畫中間
  tasks: {},
  submitted: [],
  lookEndsAt: 0,
  endsAt: 0,
});

const currentImage = game => game.images[game.imageIndex] ?? null;
const activeImages = game => game.images.filter(img => !img.dropped);
const authorsOf = image => Object.fromEntries(Object.entries(image.cells).map(([id, c]) => [id, c.by]));
// 全部要畫幾輪；有人離開時可能多一輪
const roundTotal = game => (game.phase === 'outer' ? game.round + Math.max(0, ...activeImages(game).map(img => img.todo.length)) + 1 : game.round);

function drawMs(game, cell) {
  const { scale } = C.speeds.find(s => s.id === game.options.speed);
  return C.drawSeconds[cell === 'C' ? 'center' : cell[0] === 'S' ? 'slice' : 'cell'] * 1000 * scale;
}

function beginRound(game, phase, pairs, now) {
  const tasks = Object.fromEntries(pairs.map(([id, img, cell]) => [id, { image: game.images.indexOf(img), cell }]));
  const lookEndsAt = now + C.LOOK_MS;
  Object.assign(game, { phase, tasks, submitted: [], round: game.round + 1, lookEndsAt, endsAt: lookEndsAt + drawMs(game, pairs[0][2]) });
}

function beginTimed(game, phase, ms, now) {
  Object.assign(game, { phase, tasks: {}, submitted: [], lookEndsAt: 0, endsAt: now + ms });
}

// topics：每位玩家一個題目
function startGame(game, playerIds, topics, { now, rng = Math.random }) {
  if (!isIdle(game)) throw new GameError('BAD_PHASE', '遊戲已經開始了');
  if (playerIds.length < C.minPlayers) throw new GameError('NOT_ENOUGH', `至少要 ${C.minPlayers} 人才能開始`);
  const seats = shuffle(playerIds, rng);
  Object.assign(game, {
    gameId: game.gameId + 1,
    playerIds: seats,
    images: seats.map((owner, i) => ({ topic: topics[i], owner, ...cutImage(game.options.layout, seats.length, rng), cells: {}, votes: {}, dropped: false })),
    imageIndex: 0,
    round: 0,
  });
  nextRound(game, { now, online: seats, rng });
}

function submit(game, playerId, { image, cell, ops }) {
  const task = game.tasks[playerId];
  // 晚到的封包：那一輪已經結束，安靜忽略
  if (!isDrawing(game) || !task || task.image !== image || task.cell !== cell || game.submitted.includes(playerId)) return false;
  game.images[image].cells[cell] = { by: playerId, ops: cleanOps(ops) };
  game.submitted.push(playerId);
  return true;
}

// 這一步是不是不用再等了；online：在線的人（作畫只等玩家，投票連觀戰者一起等）
function isStepDone(game, online) {
  if (isDrawing(game)) return online.filter(id => game.tasks[id]).every(id => game.submitted.includes(id));
  if (game.phase === 'vote') return online.length > 0 && online.every(id => hasVotedAll(currentImage(game), id));
  return false;
}
const hasMissing = game => Object.keys(game.tasks).some(id => !game.submitted.includes(id));

// 外圍還沒畫完就再一輪，畫完了換中間
function nextRound(game, { now, online, rng = Math.random }) {
  const images = activeImages(game);
  // 斷線的人這一輪先休息，他的份由別人補；全部都斷線就照常排，時間到會留白
  const here = game.playerIds.filter(id => online.includes(id));
  const pairs = assignRound(images, here.length ? here : game.playerIds, game.round, rng);
  if (pairs.length) return beginRound(game, 'outer', pairs, now);
  if (images.some(img => img.todo.length)) images.forEach((img) => { img.todo = []; }); // 只剩一個人在線、又輪到自己的圖：留白
  beginRound(game, 'center', images.map(img => [img.owner, img, 'C']), now);
}

// 從 from 開始找下一張要揭曉的圖；沒有了就結束
function revealFrom(game, from, now) {
  const next = game.images.findIndex((img, i) => i >= from && !img.dropped);
  if (next < 0) return Object.assign(game, { phase: 'finished', endsAt: 0 });
  game.imageIndex = next;
  beginTimed(game, 'reveal', C.REVEAL_MS, now);
}

// 時間到、大家都好了、或房主跳過：進到下一步。回傳這一輪畫好的 [{ image, cell }]（呼叫端送給大家）
function advance(game, ctx) {
  const drawn = [];
  switch (game.phase) {
    case 'outer':
    case 'center':
      for (const [playerId, { image, cell }] of Object.entries(game.tasks)) {
        game.images[image].cells[cell] ??= { by: playerId, ops: [] }; // 沒收到的留白
        drawn.push({ image, cell });
      }
      if (game.phase === 'outer') nextRound(game, ctx);
      else revealFrom(game, 0, ctx.now);
      break;
    case 'reveal':
      beginTimed(game, 'vote', C.VOTE_MS, ctx.now);
      break;
    case 'vote':
      beginTimed(game, 'result', C.RESULT_MS, ctx.now);
      break;
    case 'result':
      revealFrom(game, game.imageIndex + 1, ctx.now);
      break;
    default:
      throw new GameError('BAD_PHASE', '現在不能跳過');
  }
  return drawn;
}

function vote(game, voterId, award, cell) {
  if (game.phase !== 'vote') throw new GameError('BAD_PHASE', '現在不是投票時間');
  castVote(currentImage(game), voterId, award, cell);
}

// 有人離開，回傳剩幾個人。畫外圍時：他的圖沒有人能補中間，整張不玩了；他畫到一半的那塊還給別人畫。
// 畫中間時外圍都好了，那張圖照樣揭曉，中間留白
function leavePlayer(game, playerId) {
  game.playerIds = game.playerIds.filter(id => id !== playerId);
  const task = game.tasks[playerId];
  if (task && !game.submitted.includes(playerId)) {
    if (task.cell !== 'C') game.images[task.image].todo.push(task.cell);
    delete game.tasks[playerId];
  }
  if (game.phase === 'outer') for (const img of game.images) if (img.owner === playerId) img.dropped = true;
  return game.playerIds.length;
}

function resetGame(game) {
  const { options, gameId } = game;
  Object.assign(game, createGame(), { options, gameId });
}

module.exports = {
  createGame, startGame, submit, advance, vote, leavePlayer, resetGame,
  isDrawing, isIdle, isStepDone, hasMissing, currentImage, authorsOf, roundTotal,
};
