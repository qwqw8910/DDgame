// ================================================================
//  進房 — 身分核對、同時加入、空資料（真 socket.io + 記憶體假 DB）
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/room-join.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { makeMockDb } = require('../helpers/mockDb');
const { startServer, until, sleep } = require('../helpers/socketRoom');
const dotsBoxes = require('../../dots-boxes/index');
const scriptMurder = require('../../script-murder/index');

const secretOf = name => `secret-of-player-${name}`;
let murder, dots;

before(async () => {
  murder = await startServer({ path: '/script-murder', appId: 'script-murder', register: io => scriptMurder.registerNamespace(io, makeMockDb()) });

  // 寫入玩家要花一點時間的 DB：同時加入的人都會在別人寫完之前通過檢查
  const db = makeMockDb();
  const from = db.from.bind(db);
  db.from = (table) => {
    const q = from(table);
    if (table !== 'players') return q;
    return { ...q, upsert: (row, opts) => ({ select: () => ({ single: async () => {
      await sleep(30);
      if (row.nickname === '寫入失敗') return { data: null, error: new Error('db error') };
      return q.upsert(row, opts).select().single();
    } }) }) };
  };
  dots = await startServer({ path: '/dots-boxes', appId: 'dots-boxes', register: io => dotsBoxes.registerNamespace(io, db) });
});
after(() => { murder.close(); dots.close(); });

test('不能拿別人的 playerId 進房看他的手冊', async () => {
  const roomId = 'ID0001';
  const ps = [await murder.create(roomId, 'a', { secret: secretOf('a') })];
  for (const n of ['b', 'c', 'd', 'e']) ps.push(await murder.join(roomId, n, { secret: secretOf(n) }));
  ps[0].send('sm:start', { roomId });
  await Promise.all(ps.map(p => p.wait('sm:state', v => v.phase === 'reading')));

  const victim = ps[1];
  const listed = ps[4].last('room:players-updated').players.map(p => p.id);
  assert.ok(listed.includes(victim.id), 'playerId 本來就是公開的');

  const bare = await murder.join(roomId, 'x', { playerId: victim.id });
  assert.equal(bare.last('room:error').code, 'FORBIDDEN');
  assert.equal(bare.last('room:join-ack'), undefined);

  const other = await murder.join(roomId, 'y', { playerId: victim.id, secret: secretOf('y') });
  assert.equal(other.last('room:join-ack').type, 'spectator');
  assert.notEqual(other.id, victim.id);
  assert.equal(JSON.stringify(other.log).includes(victim.last('sm:state').me.book.intro), false);

  // 本人重連：同一個 secret 接回原座位
  victim.socket.close();
  const back = await murder.join(roomId, 'b', { secret: secretOf('b') });
  assert.equal(back.last('room:join-ack').type, 'reconnect');
  assert.equal(back.id, victim.id);
  assert.deepEqual((await back.wait('sm:state')).me.book, victim.last('sm:state').me.book);
});

test('secret 不會出現在任何廣播裡', async () => {
  const a = await dots.create('ID0002', 'a', { secret: secretOf('a') });
  const b = await dots.join('ID0002', 'b', { secret: secretOf('b') });
  await sleep(50);
  for (const p of [a, b]) assert.equal(JSON.stringify(p.log).includes('secret-of'), false);
});

test('舊版頁面（沒有 secret）照常進房、重連；更新頁面後接回原座位', async () => {
  const a = await dots.create('ID0003', 'a');
  const again = await dots.join('ID0003', 'a');
  assert.equal(again.last('room:join-ack').type, 'reconnect');
  const updated = await dots.join('ID0003', 'a', { secret: secretOf('a') });
  assert.equal(updated.last('room:join-ack').type, 'reconnect');
  assert.equal(updated.id, a.id);
});

test('同時加入：不會超過人數上限，暱稱也不會重複', async () => {
  const roomId = 'SEAT01';
  const host = await dots.create(roomId, 'host', { maxPlayers: 2 });
  const ps = await Promise.all(['x', 'y', 'z'].map(n => dots.join(roomId, n)));
  assert.deepEqual(ps.map(p => p.last('room:join-ack')?.type ?? p.last('room:error').code).sort(), ['player', 'spectator', 'spectator']);
  await until(() => host.last('room:players-updated')?.players.length === 2, '兩位玩家');

  await dots.create('SEAT02', 'host2', { maxPlayers: 2 });
  const twins = await Promise.all([1, 2].map(i => dots.join('SEAT02', 'same', { secret: secretOf(`twin-${i}`) })));
  assert.deepEqual(twins.map(p => p.last('room:join-ack')?.type ?? p.last('room:error').code).sort(), ['NICKNAME_TAKEN', 'player']);
});

test('佔了位子但 DB 寫入失敗：位子讓出來，別人可以坐', async () => {
  const host = await dots.create('SEAT03', 'host', { maxPlayers: 2 });
  const failed = await dots.join('SEAT03', '寫入失敗');
  assert.equal(failed.last('room:error').code, 'JOIN_FAILED');
  assert.equal(host.last('room:players-updated').players.length, 1);
  const next = await dots.join('SEAT03', 'next');
  assert.equal(next.last('room:join-ack').type, 'player');
});

test('每個房間事件不帶資料或帶 null：伺服器不會掛', async () => {
  const errors = [];
  const onError = err => errors.push(err.message);
  process.on('unhandledRejection', onError);
  const a = await dots.create('EMPTY1', 'a');
  for (const ev of ['create', 'join', 'kick', 'ready', 'transfer-host', 'spectator-join']) {
    a.socket.emit(`room:${ev}`);
    a.socket.emit(`room:${ev}`, null);
  }
  a.socket.emit('db:move');
  a.socket.emit('db:move', null);
  await sleep(100);
  process.off('unhandledRejection', onError);
  assert.deepEqual(errors, []);
  assert.equal(a.socket.connected, true);
});
