'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { shuffle } = require('../../../lib/shuffle');

test('shuffle：不改原陣列、元素不變、固定 rng 結果可重現', () => {
  const src = [1, 2, 3, 4];
  const out = shuffle(src, () => 0);
  assert.deepEqual(src, [1, 2, 3, 4]);
  assert.deepEqual(out, [2, 3, 4, 1]);
  assert.deepEqual([...shuffle(src)].sort(), src);
});
