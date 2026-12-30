'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanOps } = require('../../../nine-grid/logic/ops');

const line = (over = {}) => ({ k: 'line', c: '#17181c', w: 15, t: 0, d: 120, p: '0,0,1024,1024', ...over });
const fill = (over = {}) => ({ k: 'fill', c: '#ff8a1f', t: 300, p: '512,512', ...over });

test('正常的步驟照原樣收下，多餘的欄位丟掉', () => {
  assert.deepEqual(cleanOps([line({ evil: 1 }), fill()]), [line(), fill()]);
  assert.deepEqual(cleanOps([]), []);
  assert.deepEqual(cleanOps([line({ p: '-102,-102,1126,1126' })]).length, 1);
});

test('格式不對的都擋下', () => {
  const bad = [
    null, 'x', [null], [{}], [line({ k: 'image' })], [line({ c: 'red' })], [line({ c: '#fff' })], [line({ c: 5 })],
    [line({ w: 0 })], [line({ w: 999 })], [line({ w: 1.5 })], [line({ t: -1 })], [line({ d: 1e9 })],
    [line({ p: '1,2,3' })], [line({ p: '' })], [line({ p: 5 })], [line({ p: '0,0,2000,0' })], [line({ p: '1,2;alert(1)' })],
    [fill({ p: '1,2,3,4' })], [line({ p: Array(600).fill('100').join(',') })],
  ];
  for (const ops of bad) assert.throws(() => cleanOps(ops), { code: 'BAD_DRAWING' }, JSON.stringify(ops)?.slice(0, 60));
});

test('步數、填色次數與大小都有上限', () => {
  assert.equal(cleanOps(Array(100).fill(fill())).length, 100);
  assert.throws(() => cleanOps(Array(101).fill(fill())), { code: 'BAD_DRAWING' });
  assert.throws(() => cleanOps(Array(501).fill(line({ p: '0,0' }))), { code: 'BAD_DRAWING' });
  assert.throws(() => cleanOps(Array(40).fill(line({ p: Array(450).fill('100').join(',') }))), { code: 'BAD_DRAWING' });
});
