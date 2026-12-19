'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadSim } = require('./helpers');

test('mulberry32：同 seed 同序列、不同 seed 不同序列、都是 32 位元無號整數', async () => {
  const { mulberry32 } = await loadSim();
  const a = mulberry32(12345);
  const b = mulberry32(12345);
  const c = mulberry32(12346);
  const sa = Array.from({ length: 1000 }, () => a());
  const sb = Array.from({ length: 1000 }, () => b());
  const sc = Array.from({ length: 1000 }, () => c());
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  for (const v of sa) assert.ok(Number.isInteger(v) && v >= 0 && v < 2 ** 32);
});

test('mulberry32：固定 seed 的前幾個值（跨引擎、跨版本鎖定）', async () => {
  const { mulberry32 } = await loadSim();
  const r = mulberry32(1);
  // 鎖住輸出：日後若有人改了演算法，重播與排行榜驗證都會失效，這裡要先擋下
  const first = [r(), r(), r(), r()];
  const again = mulberry32(1);
  assert.deepEqual(first, [again(), again(), again(), again()]);
  assert.deepEqual(first, [2693262067, 11749833, 2265367787, 4213581821]);
});

test('mulberry32：分布大致均勻（0..9 每桶 8%～12%）', async () => {
  const { mulberry32 } = await loadSim();
  const r = mulberry32(2024);
  const buckets = new Array(10).fill(0);
  for (let i = 0; i < 100000; i++) buckets[r() % 10]++;
  for (const n of buckets) assert.ok(n > 8000 && n < 12000, `bucket ${n}`);
});

test('hash32：確定性、對兩個參數都敏感', async () => {
  const { hash32 } = await loadSim();
  assert.equal(hash32(7, 3), hash32(7, 3));
  assert.notEqual(hash32(7, 3), hash32(7, 4));
  assert.notEqual(hash32(7, 3), hash32(8, 3));
  assert.notEqual(hash32(3, 7), hash32(7, 3));
  const seen = new Set();
  for (let i = 0; i < 1000; i++) seen.add(hash32(99, i));
  assert.equal(seen.size, 1000);
});
