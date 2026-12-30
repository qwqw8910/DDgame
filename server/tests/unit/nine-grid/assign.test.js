'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GRID_CELLS, cutImage, assignRound } = require('../../../nine-grid/logic/assign');

const ids = n => Array.from({ length: n }, (_, i) => `p${i}`);
const newImages = (kind, n) => ids(n).map(owner => ({ owner, ...cutImage(kind, n), cells: {} }));

// 每一輪 here(round) 的人在線，畫到沒有外圍為止；回傳每輪幾個人在畫
function play(images, here) {
  const busy = [];
  for (let round = 0; images.some(i => i.todo.length); round++) {
    assert.ok(round < 40, '要畫得完');
    const pairs = assignRound(images, here(round), round);
    assert.equal(new Set(pairs.map(p => p[0])).size, pairs.length, '一人一輪只畫一塊');
    for (const [id, img, cell] of pairs) {
      assert.notEqual(id, img.owner, '不會畫到自己要補中間的那張');
      assert.ok(!img.cells[cell], '同一塊不會畫兩次');
      img.cells[cell] = { by: id };
    }
    busy.push(pairs.length);
  }
  return busy;
}

test('怎麼切：九宮格固定 8 塊外圍；切片比人數少一片', () => {
  assert.deepEqual([...cutImage('grid', 5).todo].sort(), [...GRID_CELLS].sort());
  const { layout, todo } = cutImage('slices', 5);
  assert.match(layout, /^m4-15-\d{1,2}$/);
  assert.deepEqual([...todo].sort(), ['S0', 'S1', 'S2', 'S3']);
});

for (const n of [3, 4, 5, 6, 7, 8]) {
  test(`${n} 人：每一輪全員都在畫；切片每人把別人的圖各畫一片`, () => {
    for (let i = 0; i < 20; i++) {
      assert.deepEqual(play(newImages('grid', n), () => ids(n)), Array(8).fill(n));
      const slices = newImages('slices', n);
      assert.deepEqual(play(slices, () => ids(n)), Array(n - 1).fill(n));
      for (const img of slices) assert.equal(new Set(Object.values(img.cells).map(c => c.by)).size, n - 1);
    }
  });
}

test('有人斷線一陣子：其他人補上，照樣每塊都畫完', () => {
  for (let i = 0; i < 50; i++) {
    const images = newImages('grid', 5);
    play(images, round => (round > 1 && round < 6 ? ids(5).slice(1) : ids(5)));
    assert.ok(images.every(img => Object.keys(img.cells).length === 8));
  }
});
