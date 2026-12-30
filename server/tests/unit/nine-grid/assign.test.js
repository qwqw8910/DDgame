'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { OUTER, openCells, assignRound } = require('../../../nine-grid/logic/assign');

const ids = n => Array.from({ length: n }, (_, i) => `p${i}`);

test('角落要等相鄰的兩個十字格畫完', () => {
  assert.deepEqual(openCells(['C']), ['T', 'R', 'B', 'L']);
  assert.deepEqual(openCells(['C', 'T', 'R', 'B']), ['L', 'TR', 'BR']);
  assert.deepEqual(openCells(['C', 'T', 'R', 'B', 'L', 'TR', 'BR']), ['TL', 'BL']);
});

// 照規則畫完一場，回傳每張圖用了幾輪、每人畫幾格
function playAll(n) {
  const players = ids(n);
  const counts = Object.fromEntries(players.map(p => [p, 0]));
  const rounds = players.map((center) => {
    const authors = { C: center };
    let used = 0;
    while (Object.keys(authors).length < 9) {
      const tasks = assignRound({ authors, players, counts });
      assert.ok(Object.keys(tasks).length > 0, '每一輪都要有人畫');
      for (const [id, cell] of Object.entries(tasks)) {
        assert.ok(!authors[cell], '同一格不會畫兩次');
        authors[cell] = id;
        counts[id]++;
      }
      used++;
    }
    assert.deepEqual(Object.keys(authors).sort(), ['C', ...OUTER].sort());
    return used;
  });
  return { rounds, counts: Object.values(counts) };
}

for (const n of [3, 4, 5, 6, 7, 8]) {
  test(`${n} 人：每人剛好 8 格外圍，每張圖 ${n === 3 ? 3 : 2} 輪`, () => {
    for (let i = 0; i < 30; i++) {
      const { rounds, counts } = playAll(n);
      assert.deepEqual(counts, Array(n).fill(8));
      assert.deepEqual(rounds, Array(n).fill(n === 3 ? 3 : 2));
    }
  });
}
