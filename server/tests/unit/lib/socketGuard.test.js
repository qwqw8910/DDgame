'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { guardSocket, checkArgs, createBucket, take, GUARD_DEFAULTS: D } = require('../../../lib/socketGuard');

test('合法 payload：物件、省略、帶 ack callback', () => {
  assert.equal(checkArgs([], D), null);
  assert.equal(checkArgs([{ roomId: 'AB12', x: 1, opts: { a: [1, 2] } }], D), null);
  assert.equal(checkArgs([() => {}], D), null);                 // room:leave 只帶 ack
  assert.equal(checkArgs([{ roomId: 'AB12' }, () => {}], D), null);
});

test('沒帶資料或帶 null → 補成 {}；只帶 ack 的不動', () => {
  let guard;
  guardSocket({ use: (fn) => { guard = fn; }, emit() {}, nsp: { name: '/' } });
  const received = (...packet) => { guard(packet, () => {}); return packet.slice(1); };
  const ack = () => {};
  assert.deepEqual(received('room:create'), [{}]);
  assert.deepEqual(received('room:kick', null), [{}]);
  assert.deepEqual(received('room:ready', null, ack), [{}, ack]);
  assert.deepEqual(received('room:leave', ack), [ack]);
});

test('第一個參數不是物件 → 拒絕', () => {
  assert.ok(checkArgs(['hello'], D));
  assert.ok(checkArgs([[1, 2]], D));
  assert.ok(checkArgs([42], D));
});

test('roomId 必須是短字串', () => {
  assert.ok(checkArgs([{ roomId: 123 }], D));
  assert.ok(checkArgs([{ roomId: '' }], D));
  assert.ok(checkArgs([{ roomId: 'x'.repeat(D.maxRoomId + 1) }], D));
});

test('字串、陣列、深度、欄位數超過上限 → 拒絕', () => {
  assert.ok(checkArgs([{ text: 'x'.repeat(D.maxString + 1) }], D));
  assert.ok(checkArgs([{ list: new Array(D.maxArray + 1).fill(0) }], D));
  let deep = {};
  const root = deep;
  for (let i = 0; i < D.maxDepth + 1; i++) { deep.n = {}; deep = deep.n; }
  assert.ok(checkArgs([root], D));
  assert.ok(checkArgs([Object.fromEntries(Array.from({ length: D.maxKeys + 1 }, (_, i) => [`k${i}`, i]))], D));
});

test('NaN / Infinity / 非純物件 / __proto__ 欄位 → 拒絕', () => {
  assert.ok(checkArgs([{ x: NaN }], D));
  assert.ok(checkArgs([{ x: Infinity }], D));
  assert.ok(checkArgs([{ d: new Date() }], D));
  assert.ok(checkArgs([JSON.parse('{"__proto__": {"polluted": 1}}')], D));
  assert.ok(checkArgs([{ roomId: 'A' }, () => {}, 1], D)); // callback 不在最後
});

test('token bucket：連發超過容量被擋，時間經過後補回', () => {
  const limits = { ...D, capacity: 3, refillPerSec: 2 };
  const b = createBucket(limits, 0);
  assert.equal(take(b, limits, 0), true);
  assert.equal(take(b, limits, 0), true);
  assert.equal(take(b, limits, 0), true);
  assert.equal(take(b, limits, 0), false);
  assert.equal(take(b, limits, 500), true);   // 0.5 秒補 1 個
  assert.equal(take(b, limits, 500), false);
  assert.equal(take(b, limits, 10_000), true); // 補滿但不超過容量
  assert.ok(b.tokens <= limits.capacity);
});
