// ================================================================
//  在房間裡改名（真 socket.io + 記憶體假 DB）
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/rename.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { makeMockDb } = require('../helpers/mockDb');
const { makeTableDb } = require('../helpers/tableDb');
const { startServer, until } = require('../helpers/socketRoom');
const { createMemoryStore } = require('../../split-bill/store');

const secretOf = name => `secret-of-player-${name}`;
const PARTY = ['know-me', 'character-storm', 'mountain-lodge', 'werewolf', 'same-word', 'dots-boxes', 'quoridor', 'gem-td', 'script-murder'];
const nsOf = app => (app === 'know-me' ? '/' : `/${app}`);
const db = makeMockDb();
let server, werewolf;

before(async () => {
  const tables = makeTableDb({ topics: [], questions: [], character_storm_words: [] });
  const shared = { ...db, from: name => (['rooms', 'players'].includes(name) ? db : tables).from(name) };
  server = await startServer({
    path: '/same-word', appId: 'same-word',
    register(io) {
      for (const id of PARTY) {
        const kit = require(`../../${id}/index`).registerNamespace(io, shared);
        if (id === 'werewolf') werewolf = kit;
      }
      require('../../split-bill/index').registerNamespace(io, shared, { store: createMemoryStore() });
    },
  });
});
after(() => server.close());

const enter = (roomId, name, app) => server.join(roomId, name, { secret: secretOf(name), ns: nsOf(app) });
// 這款遊戲的房間：借「換個遊戲」開房，不用每款各寫一次建房
async function room(app, roomId, names) {
  if (app === 'same-word') {
    const ps = [await server.create(roomId, names[0], { secret: secretOf(names[0]) })];
    for (const n of names.slice(1)) ps.push(await enter(roomId, n, app));
    return ps;
  }
  const opener = await server.create(`${roomId}X`, names[0], { secret: secretOf(names[0]) });
  opener.send('room:switch-game', { appId: app, toRoomId: roomId, maxPlayers: 8 });
  await opener.wait('room:moved');
  const ps = [];
  for (const n of names) ps.push(await enter(roomId, n, app));
  return ps;
}
const rename = (p, nickname) => p.socket.timeout(1500).emitWithAck('room:rename', { nickname });
const listed = p => p.last('room:players-updated').players.map(x => x.nickname);

test('每一款在等待室都能改名：全房看到新名字，座位與房主不變，也寫進資料庫', async (t) => {
  for (const [i, app] of PARTY.entries()) {
    await t.test(app, async () => {
      const [host, b] = await room(app, `RA000${i}`, [`主${i}`, `乙${i}`]);
      const seat = () => b.last('room:players-updated').players.find(p => p.id === host.id);
      const old = seat();

      assert.deepEqual(await rename(host, `  新主${i} `), { ok: true, nickname: `新主${i}` }, '前後空白會去掉');
      await until(() => listed(b).includes(`新主${i}`), '別人看到新名字');
      assert.deepEqual({ ...seat(), nickname: old.nickname }, old, '只有名字變了');
      assert.equal(db._players[host.id].nickname, `新主${i}`);
      host.send('room:transfer-host', { targetPlayerId: b.id });
      assert.equal((await b.wait('room:host-changed')).newHostId, b.id, '改名後仍是房主，房主的操作照常');
    });
  }
});

test('遊戲中改名：畫面上的名字一起換', async () => {
  const [a, b] = await room('dots-boxes', 'RB0001', ['甲1', '乙1']);
  a.send('db:start', { roomId: 'RB0001' });
  await b.wait('db:state', v => v.phase === 'playing');
  assert.equal((await rename(a, '甲改')).ok, true);
  const view = await b.wait('db:state', v => v.names[a.id] === '甲改');
  assert.equal(view.phase, 'playing');
});

test('改名後，累積的分數還在', async () => {
  const [a, b] = await room('werewolf', 'RB0003', ['甲3', '乙3']);
  await werewolf.awardScores('RB0003', [a.id]);
  await rename(a, '甲改3');
  const seat = () => b.last('room:players-updated').players.find(p => p.id === a.id);
  await until(() => seat().nickname === '甲改3', '別人看到新名字');
  assert.equal(seat().score, 1);
});

test('字元風暴：遊戲自己記的玩家名字也跟著換', async () => {
  const [a] = await room('character-storm', 'RB0002', ['甲2', '乙2']);
  await rename(a, '甲改2');
  const again = await enter('RB0002', '甲2', 'character-storm');
  assert.equal(again.last('room:join-ack').gameState.players.find(p => p.id === a.id).nickname, '甲改2');
});

test('身分要保密的三款：遊戲開始後不能改名，名字維持原樣', async (t) => {
  const cases = {
    werewolf: { people: 6, start: 'ww:start', state: 'ww:state' },
    'mountain-lodge': { people: 4, start: 'lodge:start', state: 'lodge:state' },
    'script-murder': { people: 5, start: 'sm:start', state: 'sm:state' },
  };
  for (const [i, [app, { people, start, state }]] of Object.entries(cases).entries()) {
    await t.test(app, async () => {
      const roomId = `RC000${i}`;
      const ps = await room(app, roomId, Array.from({ length: people }, (_, n) => `${i}號${n}`));
      ps[0].send(start, { roomId });
      await ps[1].wait(state, v => v.phase !== 'lobby');
      const res = await rename(ps[1], '混淆視聽');
      assert.equal(res.ok, false);
      assert.equal(res.code, 'FORBIDDEN');
      assert.ok(!listed(ps[0]).includes('混淆視聽'));
    });
  }
});

test('擋下：名字重複（玩家或觀戰者）、空白、太長、不是文字', async () => {
  const [a, , spectator] = await room('dots-boxes', 'RD0001', ['甲4', '乙4', '觀4']); // 2 人局，第三位觀戰
  assert.equal(spectator.last('room:join-ack').type, 'spectator');
  assert.equal((await rename(a, '乙4')).code, 'NICKNAME_TAKEN');
  assert.equal((await rename(a, '觀4')).code, 'NICKNAME_TAKEN');
  for (const bad of ['', '   ', 'x'.repeat(25), 123, null, ['甲']]) {
    assert.equal((await rename(a, bad)).code, 'BAD_PAYLOAD', JSON.stringify(bad));
  }
  assert.equal((await rename(spectator, '新觀')).code, 'FORBIDDEN', '觀戰者沒有開放改名');
  assert.equal((await rename(a, '甲4')).ok, true, '和原本一樣就當作成功');
  assert.deepEqual(listed(a).sort(), ['乙4', '甲4'].sort());
});

test('兩個人同時搶同一個名字，只有一個人拿到', async () => {
  const ps = await room('same-word', 'RD0002', ['甲5', '乙5']);
  const results = await Promise.all(ps.map(p => rename(p, '搶手')));
  assert.deepEqual(results.map(r => r.ok).sort(), [false, true]);
});

test('改名後空出來的舊名字，別人可以用', async () => {
  const [a] = await room('same-word', 'RD0003', ['甲6', '乙6']);
  await rename(a, '甲新6');
  const p = await server.join('RD0003', '甲6', { secret: secretOf('另一個人') });
  assert.equal(p.last('room:join-ack').type, 'player');
});

test('帶著舊名字重連，仍然是新名字', async () => {
  const [a, b] = await room('same-word', 'RE0001', ['甲7', '乙7']);
  await rename(a, '甲新7');
  a.socket.close();
  await b.wait('room:player-offline');
  const back = await enter('RE0001', '甲7', 'same-word');
  const ack = back.last('room:join-ack');
  assert.equal(ack.type, 'reconnect');
  assert.equal(ack.players.find(p => p.id === a.id).nickname, '甲新7');
  assert.equal((await b.wait('room:player-reconnected')).nickname, '甲新7');
});

test('改名後換個遊戲，新房間裡是新名字', async () => {
  const [a] = await room('same-word', 'RE0002', ['甲8', '乙8']);
  await rename(a, '甲新8');
  a.send('room:switch-game', { appId: 'gem-td', toRoomId: 'RE0003', maxPlayers: 4 });
  await a.wait('room:moved');
  const b2 = await enter('RE0003', '乙8', 'gem-td'); // 房主還沒到，位子上已經是新名字
  assert.ok(b2.last('room:join-ack').players.some(p => p.id === a.id && p.nickname === '甲新8'));
});

test('分帳沒有開放：名字就是身分，不會有任何回應', async () => {
  const bill = await server.create('RF0001', '甲9', { secret: secretOf('甲9') });
  bill.socket.close();
  const p = await server.join('NOROOM', '甲9', { ns: '/split-bill' });
  await assert.rejects(p.socket.timeout(200).emitWithAck('room:rename', { nickname: '新名' }));
});
