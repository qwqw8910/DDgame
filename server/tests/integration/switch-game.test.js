// ================================================================
//  換個遊戲 — 全房一起搬到另一款遊戲的新房間（真 socket.io + 記憶體假 DB）
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/switch-game.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { makeMockDb } = require('../helpers/mockDb');
const { makeTableDb } = require('../helpers/tableDb');
const { startServer, until, sleep } = require('../helpers/socketRoom');
const { timing } = require('../../room');
const { createMemoryStore } = require('../../split-bill/store');

const secretOf = name => `secret-of-player-${name}`;
const PARTY = ['know-me', 'character-storm', 'mountain-lodge', 'werewolf', 'same-word', 'dots-boxes', 'quoridor', 'gem-td', 'script-murder'];
const NS = Object.fromEntries(PARTY.map(id => [id, id === 'know-me' ? '/' : `/${id}`]));
let server;

before(async () => {
  const db = makeMockDb();
  const tables = makeTableDb({ topics: [], questions: [], character_storm_words: [] });
  const shared = { ...db, from: name => (['rooms', 'players'].includes(name) ? db : tables).from(name) }; // 房間與玩家所有遊戲共用，和正式環境一樣
  server = await startServer({
    path: '/same-word', appId: 'same-word',
    register(io) {
      for (const id of PARTY) require(`../../${id}/index`).registerNamespace(io, shared);
      require('../../split-bill/index').registerNamespace(io, shared, { store: createMemoryStore() });
    },
  });
});
after(() => server.close());

const create = (roomId, name) => server.create(roomId, name, { secret: secretOf(name) });
const join = (roomId, name, app = 'same-word') => server.join(roomId, name, { secret: secretOf(name), ns: NS[app] });
const switchTo = (p, appId, toRoomId, maxPlayers = 8) => p.send('room:switch-game', { appId, toRoomId, maxPlayers });
const names = p => p.last('room:players-updated').players.map(x => x.nickname).sort();

test('房主換遊戲：全房收到新房間；別人先到也進得去，房主晚到仍是房主', async () => {
  const [host, b, c] = [await create('SW0001', '房主'), await join('SW0001', '乙'), await join('SW0001', '丙')];
  switchTo(host, 'dots-boxes', 'SWNEW1');
  for (const p of [host, b, c]) assert.deepEqual(await p.wait('room:moved'), { appId: 'dots-boxes', roomId: 'SWNEW1' });

  // 點格棋只有 2 個位子：房主的先留著，丙不會佔走
  const b2 = await join('SWNEW1', '乙', 'dots-boxes');
  const c2 = await join('SWNEW1', '丙', 'dots-boxes');
  const host2 = await join('SWNEW1', '房主', 'dots-boxes');
  assert.equal(b2.last('room:join-ack').type, 'player');
  assert.equal(c2.last('room:join-ack').type, 'spectator');
  const ack = host2.last('room:join-ack');
  assert.notEqual(ack.type, 'spectator');
  assert.equal(ack.myPlayerId, host.id, '換遊戲後還是同一個人');
  assert.equal(ack.room.host_player_id, host.id);

  host2.send('db:start', { roomId: 'SWNEW1' });
  assert.equal((await b2.wait('db:state', v => v.phase === 'playing')).phase, 'playing');
});

test('每一款都換得過去，房主在新房間能操作', async (t) => {
  const startEvent = { 'know-me': ['start_game', 'error'], 'character-storm': ['cs:start', 'cs:error'] };
  for (const [i, app] of PARTY.filter(id => id !== 'same-word').entries()) {
    await t.test(app, async () => {
      const [from, to] = [`SA000${i}`, `SB000${i}`];
      const [host, b] = [await create(from, `主${i}`), await join(from, `乙${i}`)];
      switchTo(host, app, to, 6);
      await Promise.all([host, b].map(p => p.wait('room:moved')));
      const b2 = await join(to, `乙${i}`, app);
      const host2 = await join(to, `主${i}`, app);
      for (const p of [b2, host2]) assert.ok(p.last('room:join-ack'), JSON.stringify(p.last('room:error')));
      await until(() => names(b2).length === 2, '兩人都在新房間');
      assert.ok(b2.last('room:players-updated').players.every(p => p.is_online));
      if (startEvent[app]) {
        const [start, error] = startEvent[app];
        host2.send(start, { roomId: to });
        await sleep(30);
        assert.notEqual(host2.last(error)?.code, 'FORBIDDEN');
      } else {
        const state = b2.log.findLast(x => x.ev.endsWith(':state'));
        assert.ok(state, '先到的人收到遊戲畫面');
      }
    });
  }
});

test('舊房號之後都指向新房間：重連的人、用舊連結晚到的人，連續換兩次也一樣', async () => {
  const [host, b] = [await create('SW0002', '甲2'), await join('SW0002', '乙2')];
  b.socket.close(); // 手機鎖著，沒收到通知
  switchTo(host, 'gem-td', 'SWNEW2');
  await host.wait('room:moved');

  for (const name of ['乙2', '晚到的朋友']) {
    const late = await join('SW0002', name);
    assert.deepEqual(late.last('room:moved'), { appId: 'gem-td', roomId: 'SWNEW2' });
    assert.equal(late.last('room:join-ack'), undefined, '不會在舊房間入座');
  }

  const host2 = await join('SWNEW2', '甲2', 'gem-td');
  switchTo(host2, 'quoridor', 'SWNEW3');
  await host2.wait('room:moved');
  const late = await join('SWNEW2', '乙2', 'gem-td');
  assert.deepEqual(late.last('room:moved'), { appId: 'quoridor', roomId: 'SWNEW3' });
});

test('一次來 3 人以上，步步為營直接開 4 人局，沒有人變成觀戰', async () => {
  const people = ['甲4', '乙4', '丙4', '丁4'];
  const ps = [await create('SW0004', people[0])];
  for (const n of people.slice(1)) ps.push(await join('SW0004', n));
  switchTo(ps[0], 'quoridor', 'SWNEW4', 4);
  await ps[0].wait('room:moved');
  const moved = [];
  for (const n of [...people].reverse()) moved.push(await join('SWNEW4', n, 'quoridor'));
  assert.ok(moved.every(p => p.last('room:join-ack').type !== 'spectator'));
  moved.at(-1).send('qd:start', { roomId: 'SWNEW4' });
  await moved[0].wait('qd:state', v => v.phase === 'playing');
});

test('擋下：不是房主、換成同一款、不是遊戲的 App、房號不對', async () => {
  const [host, b] = [await create('SW0005', '甲5'), await join('SW0005', '乙5')];
  switchTo(b, 'gem-td', 'SWBAD1');
  assert.equal((await b.wait('room:error')).code, 'FORBIDDEN');
  for (const [appId, toRoomId] of [['same-word', 'SWBAD2'], ['split-bill', 'SWBAD3'], ['nope', 'SWBAD4'], ['gem-td', ''], ['gem-td', 'x'.repeat(41)], ['gem-td', undefined]]) {
    host.clear();
    switchTo(host, appId, toRoomId);
    assert.equal((await host.wait('room:error')).code, 'BAD_PAYLOAD', `${appId} ${toRoomId}`);
  }
  assert.equal(b.last('room:moved'), undefined);
});

test('連點兩下只開一間；換過之後再按，回同一間', async () => {
  const host = await create('SW0006', '甲6');
  switchTo(host, 'gem-td', 'SWNEW6');
  switchTo(host, 'quoridor', 'SWNEW7');
  await host.wait('room:moved');
  switchTo(host, 'quoridor', 'SWNEW8');
  await until(() => host.of('room:moved').length === 2, '第二次回覆');
  assert.ok(host.of('room:moved').every(m => m.roomId === 'SWNEW6'));
  assert.equal((await join('SWNEW7', '乙6', 'quoridor')).last('room:error').code, 'ROOM_NOT_FOUND');
});

test('房主沒跟過來：等有人到了，就換先到的人當房主', async () => {
  const before = timing.hostTransferMs;
  timing.hostTransferMs = 60;
  try {
    const [host, b] = [await create('SW0008', '甲8'), await join('SW0008', '乙8')];
    switchTo(host, 'gem-td', 'SWNEW9');
    await b.wait('room:moved');
    await sleep(150); // 時間到了但新房間還沒有人：繼續等
    const b2 = await join('SWNEW9', '乙8', 'gem-td');
    assert.equal(b2.last('room:join-ack').room.host_player_id, host.id);
    assert.equal((await b2.wait('room:host-changed')).newHostId, b.id);
  } finally { timing.hostTransferMs = before; }
});
