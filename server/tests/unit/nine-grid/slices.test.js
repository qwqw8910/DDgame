'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../nine-grid/gameLogic');
const C = require('../../../nine-grid/config');

const ids = n => Array.from({ length: n }, (_, i) => `p${i}`);
const submitAll = game => Object.entries(game.tasks).forEach(([id, t]) => L.submit(game, id, { ...t, ops: [] }));
const ctx = (game, online = game.playerIds) => ({ now: 5000, online });

function newGame(n) {
  const game = L.createGame();
  game.options.layout = 'slices';
  L.startGame(game, ids(n), ids(n).map(() => ({ type: 'word', word: '水豚' })), { now: 0 });
  return game;
}

for (const n of [3, 4, 5, 6, 7, 8]) {
  test(`切片 ${n} 人：每張圖全員各畫一片，一輪就揭曉，沒有人休息`, () => {
    const game = newGame(n);
    submitAll(game);
    L.advance(game, ctx(game));
    for (let image = 0; image < n; image++) {
      assert.equal(game.phase, 'outer');
      assert.equal(game.images[image].layout, `s${n}`);
      assert.equal(game.endsAt - game.lookEndsAt, C.DRAW_MS.slice);
      assert.deepEqual(Object.values(game.tasks).map(t => t.cell).sort(), ids(n).map((_, i) => `S${i}`));
      assert.ok(game.playerIds.every(id => !L.buildView(game, id).writing));
      submitAll(game);
      L.advance(game, ctx(game));
      assert.equal(game.phase, 'reveal');
      for (let i = 0; i < 3; i++) L.advance(game, ctx(game));
    }
    assert.equal(game.phase, 'finished');
  });
}

test('切片：畫到一半離開的那片留白，下一張圖照剩下的人數切；斷線的人不切給他', () => {
  const game = newGame(6);
  submitAll(game);
  L.advance(game, ctx(game));
  const [gone, off] = game.playerIds;
  const lost = game.tasks[gone].cell;
  L.leavePlayer(game, gone);
  submitAll(game);
  L.advance(game, ctx(game));
  assert.equal(game.phase, 'reveal');
  assert.equal(game.images[0].layout, 's6');
  assert.ok(!(lost in game.images[0].cells));
  for (let i = 0; i < 3; i++) L.advance(game, ctx(game, game.playerIds.filter(id => id !== off)));
  assert.equal(game.images[1].layout, 's4');
  assert.ok(!(off in game.tasks));
  // 在線不到 3 人就照原本的人數切
  submitAll(game);
  for (let i = 0; i < 4; i++) L.advance(game, ctx(game, [off]));
  assert.equal(game.images[2].layout, 's5');
});
