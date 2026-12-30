'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../nine-grid/gameLogic');
const C = require('../../../nine-grid/config');

const LINE = [{ k: 'line', c: '#17181c', w: 15, t: 0, d: 10, p: '0,0,10,10' }];
const ids = n => Array.from({ length: n }, (_, i) => `p${i}`);
const topics = n => ids(n).map(id => ({ type: 'photo', url: `網址${id}` }));

function newGame(n = 4, options = {}) {
  const game = L.createGame();
  Object.assign(game.options, options);
  L.startGame(game, ids(n), topics(n), { now: 1000 });
  return game;
}
const submitAll = game => Object.entries(game.tasks).forEach(([id, t]) => L.submit(game, id, { ...t, ops: LINE }));
const ctx = (game, online = game.playerIds) => ({ now: 5000, online });
const playTo = (game, phase) => { while (game.phase !== phase) { submitAll(game); L.advance(game, ctx(game)); } };
const drawTime = game => game.endsAt - game.lookEndsAt;

for (const [layout, n, rounds] of [['grid', 3, 9], ['grid', 8, 9], ['slices', 3, 3], ['slices', 4, 4], ['slices', 8, 8]]) {
  test(`${layout} ${n} 人：外圍 → 中間共 ${rounds} 輪，中間由沒碰過那張圖的人補，再一張一張揭曉`, () => {
    const game = newGame(n, { layout });
    for (let round = 1; round <= rounds; round++) {
      assert.equal(game.phase, round < rounds ? 'outer' : 'center');
      assert.equal(Object.keys(game.tasks).length, n, '沒有人休息');
      const view = L.buildView(game, 'p0');
      assert.deepEqual([view.round, view.roundTotal], [round, rounds]);
      assert.equal(drawTime(game), (round === rounds ? 120 : layout === 'grid' ? 90 : 120) * 1000);
      if (game.phase === 'center') {
        for (const [id, t] of Object.entries(game.tasks)) {
          assert.equal(t.cell, 'C');
          assert.ok(Object.values(game.images[t.image].cells).every(c => c.by !== id));
        }
      }
      submitAll(game);
      assert.ok(L.isStepDone(game, game.playerIds));
      assert.equal(L.advance(game, ctx(game)).length, n);
    }
    for (let i = 0; i < n; i++) {
      assert.equal(game.phase, 'reveal');
      assert.deepEqual([L.buildView(game, 'p0').imageNo, L.buildView(game, 'p0').imageCount], [i + 1, n]);
      assert.equal(Object.keys(L.currentImage(game).cells).length, layout === 'grid' ? 9 : n);
      for (const phase of ['vote', 'result']) { assert.deepEqual(L.advance(game, ctx(game)), []); assert.equal(game.phase, phase); }
      L.advance(game, ctx(game));
    }
    assert.equal(game.phase, 'finished');
    assert.throws(() => L.advance(game, ctx(game)), { code: 'BAD_PHASE' });
  });
}

test('人數不夠或已經開始不能開始；速度會改變秒數', () => {
  assert.throws(() => newGame(2), { code: 'NOT_ENOUGH' });
  const game = newGame(3, { speed: 'fast' });
  assert.equal(game.lookEndsAt, 1000 + C.LOOK_MS);
  assert.equal(drawTime(game), 45_000);
  assert.equal(drawTime(newGame(3, { speed: 'slow', layout: 'slices' })), 180_000);
  assert.throws(() => L.startGame(game, ids(3), topics(3), { now: 0 }), { code: 'BAD_PHASE' });
});

test('送出：不是自己的、重複送、晚到的都忽略；沒送的留白', () => {
  const game = newGame(3);
  const [a, b] = game.playerIds;
  const mine = game.tasks[a], theirs = game.tasks[b];
  assert.equal(L.submit(game, a, { ...theirs, ops: LINE }), false);
  assert.equal(L.submit(game, a, { ...mine, ops: LINE }), true);
  assert.equal(L.submit(game, a, { ...mine, ops: [] }), false);
  assert.throws(() => L.submit(game, b, { ...theirs, ops: 'x' }), { code: 'BAD_DRAWING' });
  L.advance(game, ctx(game));
  assert.equal(game.images[mine.image].cells[mine.cell].ops.length, 1);
  assert.deepEqual(game.images[theirs.image].cells[theirs.cell], { by: b, ops: [] });
  assert.equal(L.submit(game, b, { ...theirs, ops: LINE }), false);
});

test('斷線的人：不用等他，下一輪也不排他；回來後照常，補中間時留他的位子', () => {
  const game = newGame(4);
  const [off, ...online] = game.playerIds;
  online.forEach(id => L.submit(game, id, { ...game.tasks[id], ops: LINE }));
  assert.ok(L.isStepDone(game, online));
  assert.ok(L.hasMissing(game));
  while (game.phase === 'outer') {
    L.advance(game, ctx(game, online));
    if (game.phase === 'outer') assert.ok(!(off in game.tasks));
    submitAll(game);
  }
  assert.ok(game.images.every(img => img.todo.length === 0 && Object.keys(img.cells).length >= 8));
  assert.equal(game.tasks[off].cell, 'C');
});

test('只剩一個人在線也走得下去，畫不到的留白', () => {
  const game = newGame(3);
  for (let i = 0; i < 40 && game.phase === 'outer'; i++) L.advance(game, ctx(game, [game.playerIds[0]]));
  assert.equal(game.phase, 'center');
});

test('畫外圍時離開：他的圖不玩了，畫到一半的分給別人，其他圖照樣畫完', () => {
  const game = newGame(5);
  submitAll(game);
  L.advance(game, ctx(game));
  const gone = game.playerIds[2];
  assert.equal(L.leavePlayer(game, gone), 4);
  playTo(game, 'center');
  assert.equal(Object.keys(game.tasks).length, 4);
  playTo(game, 'reveal');
  const played = game.images.filter(img => !img.dropped);
  assert.equal(played.length, 4);
  assert.ok(played.every(img => img.owner !== gone && Object.keys(img.cells).length === 9));
  let shown = 0;
  while (game.phase !== 'finished') { if (game.phase === 'reveal') { shown++; assert.ok(!L.currentImage(game).dropped); } L.advance(game, ctx(game)); }
  assert.equal(shown, 4);
  assert.equal(Object.keys(L.buildView(game, 'p0').allAuthors).length, 4);
});

test('補中間時離開：那張圖照樣揭曉，中間留白', () => {
  const game = newGame(4);
  playTo(game, 'center');
  const gone = game.playerIds[0];
  const { image } = game.tasks[gone];
  L.leavePlayer(game, gone);
  playTo(game, 'reveal');
  assert.equal(L.buildView(game, 'p1').imageCount, 4);
  assert.ok(!('C' in game.images[image].cells));
});

test('投票：不能投自己；同票並列、票數加總頒獎', () => {
  const game = newGame(3);
  playTo(game, 'vote');
  const { cells } = L.currentImage(game);
  const by = id => Object.keys(cells).filter(c => cells[c].by === id);
  const [a, b, c] = [...game.playerIds].sort((x, y) => by(y).length - by(x).length); // c 只畫了中間
  assert.deepEqual(by(c), ['C']);
  assert.throws(() => L.vote(game, a, 'evil', by(a)[0]), { code: 'BAD_VOTE' });
  assert.throws(() => L.vote(game, a, 'evil', 'ZZ'), { code: 'BAD_VOTE' });
  assert.throws(() => L.vote(game, a, 'evil', 'constructor'), { code: 'BAD_VOTE' });
  assert.throws(() => L.vote(game, a, '__proto__', by(b)[0]), { code: 'BAD_VOTE' });
  L.vote(game, a, 'evil', by(b)[0]);
  L.vote(game, a, 'evil', by(b)[1]); // 改投
  L.vote(game, c, 'evil', by(b)[1]);
  L.vote(game, 'spectator', 'saver', by(a)[0]);
  L.vote(game, b, 'saver', 'C');
  assert.equal(L.isStepDone(game, game.playerIds), false);
  assert.deepEqual(L.buildView(game, a).myVotes, { evil: by(b)[1] });
  assert.equal(L.buildView(game, a).winners, null);
  L.advance(game, ctx(game));
  const { winners } = L.buildView(game, a);
  assert.deepEqual(winners.evil, [by(b)[1]]);
  assert.deepEqual([...winners.saver].sort(), [by(a)[0], 'C'].sort());
  assert.deepEqual(winners.ai, []);
  const awards = L.finalAwards(game.images);
  assert.deepEqual(awards.map(x => [x.id, x.playerIds.length, x.votes]), [['evil', 1, 2], ['saver', 2, 1]]);
  assert.deepEqual(awards[0].playerIds, [b]);
});

test('狀態裡沒有筆跡與題目；回大廳保留設定', () => {
  const game = newGame(3);
  submitAll(game);
  const text = JSON.stringify(L.buildView(game, 'p0'));
  assert.ok(!text.includes('網址') && !text.includes('ops') && !text.includes('0,0,10,10'));
  game.options = { layout: 'slices', speed: 'slow', mode: 'pick', photoIds: ['x'] };
  L.resetGame(game);
  assert.equal(game.phase, 'waiting');
  assert.deepEqual(game.options.photoIds, ['x']);
  assert.equal(game.gameId, 1);
});
