'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../nine-grid/gameLogic');

const ids = n => Array.from({ length: n }, (_, i) => `p${i}`);
const ctx = game => ({ now: 5000, online: game.playerIds });
const writingOf = (game, id) => L.buildView(game, id).writing;
const writers = game => game.playerIds.filter(id => writingOf(game, id));

function newGame(n, topic = i => ({ type: 'photo', url: `u${i}` })) {
  const game = L.createGame();
  L.startGame(game, ids(n), ids(n).map((_, i) => topic(i)), { now: 0 });
  L.advance(game, ctx(game));
  return game;
}
// 每一輪休息的人都寫一句，寫到這張圖揭曉
function playImage(game) {
  while (game.phase === 'outer') {
    for (const id of writers(game)) L.writeNote(game, id, { round: writingOf(game, id).round, text: `${id}第${game.round}輪` });
    L.advance(game, ctx(game));
  }
}
const nextImage = (game) => { for (let i = 0; i < 3; i++) L.advance(game, ctx(game)); };

for (const [n, count] of [[3, 1], [4, 0], [5, 2], [6, 4], [7, 6], [8, 8]]) {
  test(`${n} 人：每張圖收到 ${count} 句說明，外圍 8 格都發到，最後一張改成取名字`, () => {
    const game = newGame(n);
    assert.deepEqual(L.buildView(game, 'p0').hints, {}, '第一張沒有說明');
    for (let image = 0; image < n; image++) {
      playImage(game);
      const { hints, titles, cellHints } = game.images[image];
      assert.equal(hints.length, image ? count : 0);
      assert.equal(titles.length, image === n - 1 ? count : 0);
      assert.equal(Object.keys(cellHints).length, image && count ? 8 : 0);
      if (image && count) assert.equal(new Set(Object.values(cellHints).map(h => h.text)).size, count, '每一句都有人拿到');
      if (image === n - 1) assert.equal(L.buildView(game, 'p0').titles.length, count);
      nextImage(game);
    }
    assert.equal(game.phase, 'finished');
  });
}

test('改寫會蓋掉；太長截斷、空白不收；沒休息的人不能寫', () => {
  const game = newGame(5);
  const [w] = writers(game);
  const { round, image, kind } = writingOf(game, w);
  assert.deepEqual([image, kind], [1, 'hint']);
  assert.equal(L.writeNote(game, w, { round, text: '  \n ' }), false);
  assert.equal(L.writeNote(game, w, { round, text: { a: 1 } }), false);
  assert.ok(L.writeNote(game, w, { round, text: '牠\n看起來' }));
  assert.ok(L.writeNote(game, w, { round, text: '累'.repeat(40) }));
  assert.deepEqual(game.images[1].hints, [{ by: w, round, text: '累'.repeat(15) }]);
  assert.equal(writingOf(game, w).text, '累'.repeat(15));
  assert.equal(L.writeNote(game, w, { round: round + 1, text: '別輪' }), false);
  assert.equal(L.writeNote(game, Object.keys(game.tasks)[0], { round, text: '我在畫' }), false);
});

test('時間到才送到的那句還收；那張圖開始後就不收', () => {
  const game = newGame(5);
  const [w] = writers(game);
  const { round } = writingOf(game, w);
  L.advance(game, ctx(game));
  assert.ok(L.writeNote(game, w, { round, text: '晚一點點' }));
  playImage(game);
  nextImage(game);
  assert.equal(game.imageIndex, 1);
  assert.equal(L.writeNote(game, w, { round, text: '太晚了' }), false);
});

test('文字題目不能寫出答案', () => {
  const game = newGame(5, () => ({ type: 'word', word: '泡溫泉的水豚' }));
  const [w] = writers(game);
  const { round } = writingOf(game, w);
  for (const text of ['一隻水豚', '水 豚', '在泡溫泉']) assert.throws(() => L.writeNote(game, w, { round, text }), { code: 'BAD_NOTE' });
  assert.ok(L.writeNote(game, w, { round, text: '很放鬆的動物' }));
});
