'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../nine-grid/gameLogic');
const C = require('../../../nine-grid/config');

const LINE = [{ k: 'line', c: '#17181c', w: 15, t: 0, d: 10, p: '0,0,10,10' }];
const ids = n => Array.from({ length: n }, (_, i) => `p${i}`);
const words = n => ids(n).map(id => ({ type: 'word', word: `題目${id}` }));

function newGame(n = 4, now = 1000) {
  const game = L.createGame();
  L.startGame(game, ids(n), words(n), { now });
  return game;
}
const submitAll = game => Object.entries(game.tasks).forEach(([id, t]) => L.submit(game, id, { ...t, ops: LINE }));
const ctx = (game, now = 5000) => ({ now, online: game.playerIds });

test('人數不夠不能開始；開始後每人一張不同的圖', () => {
  assert.throws(() => L.startGame(L.createGame(), ids(2), words(2), { now: 0 }), { code: 'NOT_ENOUGH' });
  const game = newGame(5);
  assert.equal(game.phase, 'center');
  assert.deepEqual(Object.values(game.tasks).map(t => t.image).sort(), [0, 1, 2, 3, 4]);
  assert.ok(Object.values(game.tasks).every(t => t.cell === 'C'));
  assert.equal(game.lookEndsAt, 1000 + C.LOOK_MS);
  assert.equal(game.endsAt, 1000 + C.LOOK_MS + C.DRAW_MS.center);
  assert.throws(() => L.startGame(game, ids(5), words(5), { now: 0 }), { code: 'BAD_PHASE' });
});

test('整場流程：中心 → 十字 → 角落 → 揭曉 → 投票 → 公布 → 下一張 → 結束', () => {
  const game = newGame(4);
  submitAll(game);
  assert.ok(L.isStepDone(game, game.playerIds));
  assert.deepEqual(L.advance(game, ctx(game)), ['C']);
  for (let i = 0; i < 4; i++) {
    assert.equal(game.imageIndex, i);
    assert.equal(game.phase, 'outer');
    assert.equal(game.endsAt - game.lookEndsAt, C.DRAW_MS.cross);
    submitAll(game);
    assert.deepEqual(L.advance(game, ctx(game)).sort(), ['B', 'L', 'R', 'T']);
    assert.equal(game.endsAt - game.lookEndsAt, C.DRAW_MS.corner);
    submitAll(game);
    L.advance(game, ctx(game));
    assert.equal(game.phase, 'reveal');
    assert.equal(Object.keys(L.currentImage(game).cells).length, 9);
    L.advance(game, ctx(game));
    assert.equal(game.phase, 'vote');
    L.advance(game, ctx(game));
    assert.equal(game.phase, 'result');
    assert.deepEqual(L.advance(game, ctx(game)), i < 3 ? ['C'] : []);
  }
  assert.equal(game.phase, 'finished');
  assert.throws(() => L.advance(game, ctx(game)), { code: 'BAD_PHASE' });
});

test('送出：不是自己的格子、重複送、晚到的都忽略；沒送的留白', () => {
  const game = newGame(3);
  const [a, b] = game.playerIds;
  assert.equal(L.submit(game, a, { image: 1, cell: 'C', ops: LINE }), false);
  assert.equal(L.submit(game, a, { image: 0, cell: 'C', ops: LINE }), true);
  assert.equal(L.submit(game, a, { image: 0, cell: 'C', ops: [] }), false);
  assert.throws(() => L.submit(game, b, { image: 1, cell: 'C', ops: 'x' }), { code: 'BAD_DRAWING' });
  L.advance(game, ctx(game));
  assert.equal(game.images[0].cells.C.ops.length, 1);
  assert.deepEqual(game.images[1].cells.C, { by: b, ops: [] });
  assert.equal(L.submit(game, b, { image: 1, cell: 'C', ops: LINE }), false);
});

test('斷線的人：不用等他送出，下一輪也不排他', () => {
  const game = newGame(4);
  const [off, ...online] = game.playerIds;
  online.forEach(id => L.submit(game, id, { ...game.tasks[id], ops: LINE }));
  assert.ok(L.isStepDone(game, online));
  assert.ok(L.hasMissing(game));
  L.advance(game, { now: 0, online });
  assert.ok(!(off in game.tasks));
  assert.equal(Object.keys(game.tasks).length, 3);
});

test('離開：沒畫的中心格整張不玩；外圍沒畫的格子下一輪分給別人', () => {
  const game = newGame(5);
  const quitter = game.playerIds[0];
  assert.equal(L.leavePlayer(game, quitter), 4);
  submitAll(game);
  L.advance(game, ctx(game));
  assert.equal(game.images.length, 4);
  // 十字輪少一個人畫
  const gone = Object.keys(game.tasks)[0];
  const cell = game.tasks[gone].cell;
  assert.equal(L.leavePlayer(game, gone), 3);
  submitAll(game);
  L.advance(game, ctx(game));
  assert.equal(game.phase, 'outer');
  assert.ok(Object.values(game.tasks).some(t => t.cell === cell), '沒畫的十字格先補');
  for (let i = 0; i < 4 && game.phase === 'outer'; i++) { submitAll(game); L.advance(game, ctx(game)); }
  assert.equal(game.phase, 'reveal');
  assert.equal(Object.keys(L.currentImage(game).cells).length, 9);
});

test('投票：不能投自己、萬惡之源不能投中心；同票並列、票數加總頒獎', () => {
  const game = newGame(3);
  while (game.phase !== 'vote') { submitAll(game); L.advance(game, ctx(game)); }
  const { cells } = L.currentImage(game);
  const by = id => Object.keys(cells).filter(c => cells[c].by === id && c !== 'C');
  const [a, b, c] = game.playerIds;
  assert.throws(() => L.vote(game, a, 'evil', by(a)[0]), { code: 'BAD_VOTE' });
  assert.throws(() => L.vote(game, cells.C.by === a ? b : a, 'evil', 'C'), { code: 'BAD_VOTE' });
  assert.throws(() => L.vote(game, a, 'evil', 'ZZ'), { code: 'BAD_VOTE' });
  assert.throws(() => L.vote(game, a, 'evil', 'constructor'), { code: 'BAD_VOTE' });
  assert.throws(() => L.vote(game, a, '__proto__', by(b)[0]), { code: 'BAD_VOTE' });
  L.vote(game, a, 'evil', by(b)[0]);
  L.vote(game, a, 'evil', by(b)[1]); // 改投
  L.vote(game, c, 'evil', by(b)[1]);
  L.vote(game, 'spectator', 'saver', by(a)[0]);
  L.vote(game, b, 'saver', by(c)[0]);
  assert.equal(L.isStepDone(game, game.playerIds), false);
  assert.deepEqual(L.buildView(game, a).myVotes, { evil: by(b)[1] });
  assert.equal(L.buildView(game, a).winners, null);
  L.advance(game, ctx(game));
  const { winners } = L.buildView(game, a);
  assert.deepEqual(winners.evil, [by(b)[1]]);
  assert.deepEqual([...winners.saver].sort(), [by(a)[0], by(c)[0]].sort());
  assert.deepEqual(winners.ai, []);
  const awards = L.finalAwards(game.images);
  assert.deepEqual(awards.map(x => [x.id, x.playerIds.length, x.votes]), [['evil', 1, 2], ['saver', 2, 1]]);
  assert.deepEqual(awards[0].playerIds, [b]);
});

test('狀態裡沒有筆跡與題目；回大廳保留選題設定', () => {
  const game = newGame(3);
  submitAll(game);
  const text = JSON.stringify(L.buildView(game, 'p0'));
  assert.ok(!text.includes('題目') && !text.includes('ops') && !text.includes('0,0,10,10'));
  game.options = { mode: 'pick', photoIds: ['x'] };
  L.resetGame(game);
  assert.equal(game.phase, 'waiting');
  assert.deepEqual(game.options.photoIds, ['x']);
  assert.equal(game.gameId, 1);
});
