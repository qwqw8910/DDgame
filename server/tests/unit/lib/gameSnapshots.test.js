'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeTableDb } = require('../../helpers/tableDb');
const { createSnapshots, removeExpired, timing } = require('../../../lib/gameSnapshots');

const ROOM = 'R1';

// 一台伺服器：state 是目前的遊戲狀態，online 是房裡有沒有人連著
function makeServer(db, state = { game: { step: 1 } }) {
  const server = { state, online: true };
  Object.assign(server, { conflicts: 0 }, createSnapshots(db, {
    appId: 'demo', tag: 'Test', capture: () => server.state, hasSockets: () => server.online,
    onConflict: () => { server.conflicts++; },
  }));
  // flush 後就不再寫，測試要重複存，所以等 touch 的計時器
  server.save = async () => { server.touch(ROOM); await new Promise(r => setTimeout(r, timing.saveDelayMs + 10)); };
  return server;
}
const rowOf = db => db.rows('game_snapshots')[0];

test.beforeEach(() => { timing.saveDelayMs = 5; });

test('存了讀得回來；計時器不會存進去', async () => {
  const db = makeTableDb();
  const timer = setTimeout(() => {}, 1000);
  const a = makeServer(db, { game: { step: 3, _timer: timer, order: { b: 1, a: 2 } } });
  await a.save();
  clearTimeout(timer);
  const back = await makeServer(db).load(ROOM);
  assert.deepEqual(back, { game: { step: 3, order: { b: 1, a: 2 } } });
  assert.deepEqual(Object.keys(back.game.order), ['b', 'a'], '欄位順序不變');
});

test('內容沒變就不寫', async () => {
  const db = makeTableDb();
  const a = makeServer(db);
  await a.save();
  rowOf(db).state = '沒有被重寫';
  await a.save();
  assert.equal(rowOf(db).state, '沒有被重寫');
  a.state = { game: { step: 2 } };
  await a.save();
  assert.deepEqual(JSON.parse(rowOf(db).state), { game: { step: 2 } });
});

test('換版交接：舊的那台還有人就以它為準；沒人了就不能蓋掉新的', async () => {
  const db = makeTableDb();
  const old = makeServer(db);
  await old.save();
  const fresh = makeServer(db);
  await fresh.load(ROOM);
  assert.equal(await fresh.loadNewer(ROOM), null, '沒有更新的進度');

  fresh.state = { game: { step: 'fresh' } };
  await fresh.save();
  assert.equal(await fresh.loadNewer(ROOM), null, '自己寫的不算');

  await old.flush(); // 內容沒變也要重寫
  fresh.state = { game: { step: 'fresh 2' } };
  await fresh.save();
  assert.equal(fresh.conflicts, 1, '還沒看過舊的那台存的，不能蓋掉');
  assert.deepEqual(await fresh.loadNewer(ROOM), { game: { step: 1 } });
  assert.equal(await fresh.loadNewer(ROOM), null, '同一份只接一次');

  const late = makeServer(db);
  late.online = false;
  late.state = { game: { step: 'stale' } };
  await late.save();
  assert.deepEqual(JSON.parse(rowOf(db).state), { game: { step: 1 } });

  await fresh.save(); // 看過之後就可以接著存
  assert.deepEqual(JSON.parse(rowOf(db).state), { game: { step: 'fresh 2' } });
});

test('寫入成功但沒收到回應：發現那份是自己寫的，之後照常存檔', async () => {
  const db = makeTableDb();
  const a = makeServer(db);
  await a.save();
  rowOf(db).saved_at += 1; // 資料庫裡是自己較新的一次寫入，但程式不知道
  a.state = { game: { step: 2 } };
  await a.save();
  assert.equal(a.conflicts, 1);
  assert.equal(await a.loadNewer(ROOM), null);
  await a.save();
  assert.deepEqual(JSON.parse(rowOf(db).state), { game: { step: 2 } });
});

test('交接期過後：有人連著就直接寫；房裡沒人時，別台寫過就不寫', async (t) => {
  const db = makeTableDb();
  const a = makeServer(db);
  await a.save();
  t.mock.method(Date, 'now', () => new Date().getTime() + timing.handoverMs + 1000);
  rowOf(db).instance = 'other';
  a.state = { game: { step: 2 } };
  a.online = false;
  await a.save();
  assert.deepEqual(JSON.parse(rowOf(db).state), { game: { step: 1 } });
  a.online = true;
  await a.save();
  assert.deepEqual(JSON.parse(rowOf(db).state), { game: { step: 2 } });
  assert.equal(a.conflicts, 0);
});

test('別的遊戲、過期的存檔不接回；過期的會清掉', async () => {
  const db = makeTableDb();
  const a = makeServer(db);
  await a.save();
  rowOf(db).app_id = 'other';
  assert.equal(await a.load(ROOM), null);
  rowOf(db).app_id = 'demo';
  rowOf(db).saved_at = Date.now() - timing.maxAgeMs - 1000;
  assert.equal(await a.load(ROOM), null);
  await removeExpired(db);
  assert.equal(db.rows('game_snapshots').length, 0);
});

test('還沒建表：提醒一次就停用，不丟錯', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const error = { code: 'PGRST205', message: 'Could not find the table' };
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: null, error }), upsert: async () => ({ error }), insert: async () => ({ error }) };
  const a = makeServer({ from: () => query });
  await a.save();
  await a.save();
  assert.equal(await a.load(ROOM), null);
  assert.equal(warn.mock.callCount(), 1);
});
