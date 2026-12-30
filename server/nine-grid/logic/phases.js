'use strict';

// ================================================================
//  階段推進（純函式，不碰 socket 與計時器）
//
//  waiting → center → outer（九宮格 2～3 輪、切片 1 輪）→ reveal → vote → result ─還有圖→ outer
//                                                              └─沒有了→ finished → waiting
//
//  作畫階段：tasks = { 玩家: { image, cell } }，submitted = 已送出的玩家
//  image.layout：這張圖怎麼切，'grid' 或 's3'～'s8'（幾片）
// ================================================================

const { GameError } = require('../../lib/gameError');
const { shuffle } = require('../../lib/shuffle');
const C = require('../config');
const { OUTER, CROSS, assignRound, assignSlices } = require('./assign');
const { openSlots, dealNotes } = require('./notes');
const { cleanOps } = require('./ops');
const { castVote, hasVotedAll } = require('./votes');

const DRAWING = ['center', 'outer'];
const isDrawing = game => DRAWING.includes(game.phase);
const isIdle = game => game.phase === 'waiting' || game.phase === 'finished';

const createGame = () => ({
  phase: 'waiting',
  gameId: 0,       // 每開一場加 1，前端用來分辨收到的圖是不是這一場的
  options: { layout: 'grid', mode: 'random', photoIds: [] },
  playerIds: [],   // 還在玩的人
  images: [],      // { topic, layout, cells: { 格子: { by, ops } }, votes, hints, titles, cellHints }
  imageIndex: 0,
  tasks: {},
  submitted: [],
  counts: {},      // 每個人畫了幾格外圍
  round: 0,        // 外圍第幾輪（整場累計）
  slots: {},       // 休息的人要寫什麼，見 notes.js
  lookEndsAt: 0,
  endsAt: 0,
});

const currentImage = game => game.images[game.imageIndex] ?? null;
const authorsOf = image => Object.fromEntries(Object.entries(image.cells).map(([id, c]) => [id, c.by]));

function beginRound(game, tasks, drawMs, now) {
  game.tasks = tasks;
  game.submitted = [];
  game.lookEndsAt = now + C.LOOK_MS;
  game.endsAt = game.lookEndsAt + drawMs;
}

function beginTimed(game, phase, ms, now) {
  Object.assign(game, { phase, tasks: {}, submitted: [], lookEndsAt: 0, endsAt: now + ms });
}

// topics：每位玩家一個題目；第一棒全員同時畫，每人一張不同的圖
function startGame(game, playerIds, topics, { now, rng = Math.random }) {
  if (!isIdle(game)) throw new GameError('BAD_PHASE', '遊戲已經開始了');
  if (playerIds.length < C.minPlayers) throw new GameError('NOT_ENOUGH', `至少要 ${C.minPlayers} 人才能開始`);
  const seats = shuffle(playerIds, rng);
  Object.assign(game, {
    phase: 'center',
    gameId: game.gameId + 1,
    playerIds: seats,
    images: seats.map((_, i) => ({
      topic: topics[i], layout: game.options.layout === 'slices' ? `s${seats.length}` : 'grid',
      cells: {}, votes: {}, hints: [], titles: [], cellHints: {},
    })),
    imageIndex: 0,
    round: 0,
    slots: {},
    counts: Object.fromEntries(seats.map(id => [id, 0])),
  });
  beginRound(game, Object.fromEntries(seats.map((id, i) => [id, { image: i, cell: 'C' }])), C.DRAW_MS.center, now);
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

// 開始這張圖的下一輪；外圍都畫好了就揭曉
function nextRound(game, ctx) {
  const image = currentImage(game);
  const begin = image.layout === 'grid' ? nextGridRound : nextSliceRound;
  if (!begin(game, image, ctx)) return beginTimed(game, 'reveal', C.REVEAL_MS, ctx.now);
  game.phase = 'outer';
}

const tasksFor = (game, drawn) =>
  Object.fromEntries(Object.entries(drawn).map(([id, cell]) => [id, { image: game.imageIndex, cell }]));

// 切片只有一輪：照現在的人數切。中途離開的人那一片留白，下一張圖少切一片
function nextSliceRound(game, image, { now, online, rng }) {
  if (image.dealt) return false;
  image.dealt = true;
  // 斷線的人不切給他；在線的人太少就照常切，時間到會留白
  const here = game.playerIds.filter(id => online.includes(id));
  const drawn = assignSlices(here.length >= C.minPlayers ? here : game.playerIds, rng);
  image.layout = `s${Object.keys(drawn).length}`;
  beginRound(game, tasksFor(game, drawn), C.DRAW_MS.slice, now);
  return true;
}

function nextGridRound(game, image, { now, online, rng = Math.random }) {
  if (OUTER.every(id => image.cells[id])) return false;
  // 斷線的人這一輪先休息；全部都斷線就照常排，時間到會留白
  const here = game.playerIds.filter(id => online.includes(id));
  const drawn = assignRound({ authors: authorsOf(image), players: here.length ? here : game.playerIds, counts: game.counts, rng });
  for (const id of Object.keys(drawn)) game.counts[id]++;
  const hasCross = Object.values(drawn).some(cell => CROSS.includes(cell));
  dealNotes(image, drawn, rng);
  openSlots(game, game.playerIds.filter(id => !drawn[id]));
  beginRound(game, tasksFor(game, drawn), hasCross ? C.DRAW_MS.cross : C.DRAW_MS.corner, now);
  return true;
}

// 時間到、大家都好了、或房主跳過：進到下一步。
// 回傳接下來要用到的新筆跡：目前這張圖的哪幾格（呼叫端送給大家）
function advance(game, ctx) {
  let drawn = [];
  switch (game.phase) {
    case 'center':
    case 'outer':
      for (const [playerId, { image, cell }] of Object.entries(game.tasks)) {
        game.images[image].cells[cell] ??= { by: playerId, ops: [] }; // 沒收到的留白
        drawn.push(cell);
      }
      if (game.phase === 'center') {
        game.images = game.images.filter(img => img.cells.C); // 還沒畫中心就離開的人，那張圖不玩了
        drawn = ['C'];
      }
      nextRound(game, ctx);
      break;
    case 'reveal':
      beginTimed(game, 'vote', C.VOTE_MS, ctx.now);
      break;
    case 'vote':
      beginTimed(game, 'result', C.RESULT_MS, ctx.now);
      break;
    case 'result':
      if (game.imageIndex + 1 < game.images.length) {
        game.imageIndex++;
        drawn = ['C'];
        nextRound(game, ctx);
      } else {
        Object.assign(game, { phase: 'finished', endsAt: 0 });
      }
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

// 有人離開：還沒畫的格子不留給他，下一輪會重新分配。回傳剩幾個人
function leavePlayer(game, playerId) {
  game.playerIds = game.playerIds.filter(id => id !== playerId);
  delete game.slots[playerId];
  if (isDrawing(game) && !game.submitted.includes(playerId)) {
    if (game.phase === 'outer' && game.tasks[playerId]) game.counts[playerId]--;
    delete game.tasks[playerId];
  }
  return game.playerIds.length;
}

function resetGame(game) {
  const { options, gameId } = game;
  Object.assign(game, createGame(), { options, gameId });
}

module.exports = {
  createGame, startGame, submit, advance, vote, leavePlayer, resetGame,
  isDrawing, isIdle, isStepDone, hasMissing, currentImage, authorsOf,
};
