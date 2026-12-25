// ================================================================
//  伺服器重啟後的房間 — 等人回來、房主轉移、新舊交接、不能接回的情況
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/restart-room.test.js
// ================================================================
'use strict';

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { makeMockDb } = require('../helpers/mockDb');
const { sleep, until } = require('../helpers/socketRoom');
const { restartable, viewIs } = require('../helpers/restart');
const { timing: snapshot } = require('../../lib/gameSnapshots');
const { timing: restore } = require('../../room/restore');

const NAMES = ['a', 'b', 'c', 'd', 'e'];
const SAVE_MS = 20;
let server, db;

beforeEach(async () => {
  snapshot.saveDelayMs = SAVE_MS;
  restore.reconnectGraceMs = 20000;
  db = makeMockDb();
  server = await restartable({
    path: '/script-murder', appId: 'script-murder',
    register: (io) => require('../../script-murder/index').registerNamespace(io, db),
  }, db);
});
afterEach(() => server.close());

const ready = p => p.send('sm:ready', { roomId: 'R1', ready: true });
const phaseIs = (p, phase) => viewIs(p, 'sm:state', v => v.phase === phase, `${p.name} 到 ${phase}`);
const row = () => db._rows('game_snapshots')[0];

async function reading() {
  const ps = await server.room('R1', NAMES);
  ps[0].send('sm:start', { roomId: 'R1' });
  await Promise.all(ps.map(p => phaseIs(p, 'reading')));
  return ps;
}

test('準備好的人先連回來：不會因為「在線的人都準備好了」就提早往下走', async () => {
  const ps = await reading();
  ready(ps[0]); ready(ps[1]);
  await viewIs(ps[4], 'sm:state', v => JSON.stringify(v).includes('id-b'));
  await sleep(50);
  await server.restart();
  const [a, b] = await server.joinAll('R1', ['a', 'b']);
  await sleep(100);
  assert.equal(b.last('sm:state').phase, 'reading');
  assert.ok(a.last('room:join-ack').players.every(p => p.is_online), '其他人還在重連，先不顯示離線');
  const rest = await server.joinAll('R1', ['c', 'd', 'e']);
  rest.forEach(ready);
  await phaseIs(a, 'act');
});

test('等太久沒回來的人算斷線：遊戲往下走，房主換人', async (t) => {
  const { setTimeout: real } = globalThis;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => real(fn, ms === 30000 ? 100 : ms, ...args)); // 房主離線 30 秒才換人
  const ps = await reading();
  ps.slice(1).forEach(ready);
  await sleep(50);
  restore.reconnectGraceMs = 200;
  await server.restart();
  const back = await server.joinAll('R1', ['b', 'c', 'd', 'e']);
  assert.equal(back[0].last('sm:state').phase, 'reading');
  await phaseIs(back[0], 'act');
  const players = back[0].last('room:players-updated').players;
  assert.deepEqual(players.filter(p => !p.is_online).map(p => p.id), ['id-a']);
  await back[0].wait('room:host-changed', d => d.newHostId !== 'id-a');
});

test('當機（來不及存檔）：從最近一次自動存檔接回', async () => {
  const ps = await reading();
  const book = ps[2].last('sm:state').me.book;
  await until(() => row()?.state.includes('reading'), '自動存檔');
  await server.restart({ flush: false });
  const [c] = await server.joinAll('R1', ['c']);
  await phaseIs(c, 'reading');
  assert.deepEqual(c.last('sm:state').me.book, book);
});

test('換版交接：先到新伺服器的人，等舊的那台存檔後也換成最新進度', async () => {
  const ps = await reading();
  await until(() => row()?.state.includes('reading'), '自動存檔');
  const old = await server.deploy();
  const [e] = await server.joinAll('R1', ['e']); // e 重新整理，先到了新的那台
  assert.equal(e.last('sm:state').phase, 'reading');

  ps.forEach(ready); // 其他人在舊的那台繼續玩
  await phaseIs(ps[0], 'act');
  await old.kill();
  const [a] = await server.joinAll('R1', ['a']);
  await phaseIs(a, 'act');
  assert.equal(a.of('sm:state')[0].phase, 'act', '不會先看到舊的進度');
  await phaseIs(e, 'act');
});

test('換版交接：新的那台有存檔在排隊，不會蓋掉舊的那台關機前存的進度', async () => {
  const ps = await reading();
  await until(() => row()?.state.includes('reading'), '自動存檔');
  const old = await server.deploy();
  snapshot.saveDelayMs = 400; // 新的那台等舊的關機後才輪到存檔
  const [e] = await server.joinAll('R1', ['e']);
  await phaseIs(e, 'reading');
  ps.forEach(ready);
  await phaseIs(ps[0], 'act');
  await old.kill();
  await phaseIs(e, 'act'); // 存檔時發現有更新的進度，不用等別人進房就換過去
  const [a] = await server.joinAll('R1', ['a']);
  await phaseIs(a, 'act');
});

const UNUSABLE = {
  '存檔格式的版本不同':     s => ({ ...s, v: 999 }),
  '存檔裡的劇本已經不存在': s => ({ ...s, game: { ...s.game, scriptId: 'no-such-script' } }),
};
for (const [reason, change] of Object.entries(UNUSABLE)) {
  test(`${reason}：回到大廳，房間照常可用`, async () => {
    await reading();
    await server.restart();
    row().state = JSON.stringify(change(JSON.parse(row().state)));
    const back = await server.joinAll('R1', NAMES);
    await phaseIs(back[0], 'lobby');
    back[0].send('sm:start', { roomId: 'R1' });
    await phaseIs(back[4], 'reading');
  });
}

test('還沒建立存檔資料表：遊戲照常，重啟後回到大廳', async () => {
  const from = db.from.bind(db);
  const error = { code: 'PGRST205', message: 'Could not find the table' };
  const missing = { select: () => missing, eq: () => missing, update: () => missing, maybeSingle: async () => ({ data: null, error }), upsert: async () => ({ error }), insert: async () => ({ error }), then: (res, rej) => Promise.resolve({ error }).then(res, rej) };
  db.from = table => (table === 'game_snapshots' ? missing : from(table));
  await reading();
  await server.restart();
  const back = await server.joinAll('R1', NAMES);
  assert.equal(back[0].last('room:join-ack').type, 'reconnect');
  await phaseIs(back[0], 'lobby');
});
