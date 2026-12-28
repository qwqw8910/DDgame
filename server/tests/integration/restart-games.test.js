// ================================================================
//  伺服器重啟後接回同一局 — 每個支援的遊戲（真 socket.io + 記憶體假 DB）
//  每款都測兩件事：重啟前後每個人的畫面相同、能繼續玩；時限在重啟期間過了也會自動往下走。
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/restart-games.test.js
// ================================================================
'use strict';

process.env.SM_BOT_DELAY = '0.05';
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { makeMockDb } = require('../helpers/mockDb');
const { restartable, expireDeadlines, withoutTimes, viewIs } = require('../helpers/restart');
const { timing } = require('../../lib/gameSnapshots');
const lodge = require('../../mountain-lodge/gameLogic');

lodge.config.passLockSeconds = 0;
timing.resumeMinMs = 300; // 接回後至少留多久（正式環境 30 秒）

const GAMES = {
  'dots-boxes': {
    event: 'db:state', names: ['a', 'b'], opts: { maxPlayers: 2 },
    async play({ send, see, turn }) {
      send(0, 'db:start');
      await see(v => v.phase === 'playing');
      turn().send('db:move', { roomId: 'R1', edge: 3 });
      await see(v => v.moveCount === 1);
    },
    async carryOn({ see, turn }) {
      turn().send('db:move', { roomId: 'R1', edge: 4 });
      await see(v => v.moveCount === 2);
    },
  },
  quoridor: {
    event: 'qd:state', names: ['a', 'b'], opts: { maxPlayers: 4 },
    async play({ send, see, turn }) {
      send(0, 'qd:start');
      await see(v => v.phase === 'playing');
      turn().send('qd:wall', { roomId: 'R1', wall: { r: 3, c: 3, o: 'h' } });
      await see(v => v.moveCount === 1);
    },
    async carryOn({ see, turn }) {
      turn().send('qd:wall', { roomId: 'R1', wall: { r: 5, c: 5, o: 'v' } });
      await see(v => v.moveCount === 2);
    },
  },
  'script-murder': {
    event: 'sm:state', names: ['a', 'b', 'c', 'd', 'e'],
    async play({ ps, send, see, view }) {
      send(0, 'sm:start');
      await see(v => v.phase === 'reading');
      ps.forEach((_, i) => send(i, 'sm:ready', { ready: true }));
      await see(v => v.phase === 'act');
      // 序幕和第一幕的劇情：發言由輪到的人按「我說完了」，旁白和公布道具由房主按下一個
      while (view().step === 'brief') {
        const { actIndex, brief: { idx, items } } = view();
        const speaker = ps.find(p => p.id === items[idx].playerId);
        if (speaker) speaker.send('sm:ready', { roomId: 'R1', ready: true });
        else send(0, 'sm:brief-next');
        await see(v => v.step !== 'brief' || v.actIndex > actIndex || v.brief.idx > idx);
      }
      await see(v => v.actIndex === 1 && v.step === 'search' && v.endsAt); // 停在有倒數的步驟
    },
    async carryOn({ ps, send, see }) {
      ps.forEach((_, i) => send(i, 'sm:ready', { ready: true }));
      await see(v => v.step === 'discuss');
    },
    expired: v => v.step === 'discuss',
  },
  werewolf: {
    event: 'ww:state', names: ['a', 'b', 'c', 'd', 'e', 'f'],
    async play({ send, see }) {
      send(0, 'ww:start');
      await see(v => v.phase === 'dealing' && v.me.role);
    },
    async carryOn() {}, // 發牌階段只等時間到，由 expired 檢查
    expired: v => v.phase === 'night',
  },
  'mountain-lodge': {
    event: 'lodge:state', names: ['a', 'b', 'c', 'd'], opts: { maxPlayers: 4 },
    async play({ ps, send, see, view }) {
      send(0, 'lodge:start');
      await see(v => v.phase === 'passing');
      for (let kept = 0; kept < 4; kept++) {
        const actor = ps.find(p => p.id === view().actorId);
        await viewIs(actor, 'lodge:state', v => v.me.hand.length === 2);
        const { hand, passTargets } = actor.last('lodge:state').me;
        actor.send('lodge:keep', { roomId: 'R1', cardId: hand[0].id, passTo: passTargets[0] ?? null });
        await see(v => v.phase !== 'passing' || v.keptIds.length > kept);
      }
      await see(v => v.phase === 'discussion');
    },
    async carryOn({ ps, send, see }) {
      send(0, 'lodge:end-discussion');
      await see(v => v.phase === 'voting');
      ps.forEach((_, i) => send(i, 'lodge:vote', { targetId: ps[0].id }));
      await see(v => v.phase === 'result');
    },
    expired: v => v.phase === 'voting',
  },
  'same-word': {
    event: 'sw:state', names: ['a', 'b', 'c'],
    async play({ send, see }) {
      send(0, 'sw:start');
      await see(v => v.phase === 'writing');
      send(0, 'sw:submit', { word: '西瓜' });
      await see(v => v.submitted['id-a']);
    },
    async carryOn({ send, see, view }) {
      assert.equal(view().myWord, '西瓜');
      send(1, 'sw:submit', { word: '西瓜' });
      send(2, 'sw:submit', { word: '鳳梨' });
      await see(v => v.phase === 'revealed');
      assert.deepEqual(view().scores, { 'id-a': 1, 'id-b': 1, 'id-c': 0 });
    },
    expired: v => v.phase === 'revealed',
  },
};

let server;
afterEach(() => server?.close());

async function playThen(appId, betweenServers) {
  const game = GAMES[appId];
  const db = makeMockDb();
  server = await restartable({
    path: `/${appId}`, appId, register: (io) => require(`../../${appId}/index`).registerNamespace(io, db),
  }, db);
  const toolsFor = ps => ({
    ps,
    view: () => ps[0].last(game.event),
    send: (i, ev, data) => ps[i].send(ev, { roomId: 'R1', ...data }),
    see: pred => Promise.all(ps.map(p => viewIs(p, game.event, pred))),
    turn: () => { const v = ps[0].last(game.event); return ps.find(p => p.id === v.players[v.turn]); },
  });
  const views = ps => ps.map(p => withoutTimes(p.last(game.event)));

  const before = await server.room('R1', game.names, game.opts);
  await game.play(toolsFor(before));
  await new Promise(r => setTimeout(r, 30)); // 等最後一次推送
  const seen = views(before);
  await server.restart();
  betweenServers?.(db);
  const reopenedAt = Date.now();
  const after = await server.joinAll('R1', game.names);
  assert.deepEqual(after.map(p => p.last('room:join-ack').type), game.names.map(() => 'reconnect'));
  await toolsFor(after).see(() => true);
  return { game, seen, reopenedAt, views: () => views(after), tools: toolsFor(after) };
}

for (const [appId, { expired }] of Object.entries(GAMES)) {
  test(`${appId}：重啟後每個人的畫面不變，可以接著玩`, async () => {
    const { game, seen, views, tools } = await playThen(appId);
    await new Promise(r => setTimeout(r, 30));
    assert.deepEqual(views(), seen);
    await game.carryOn(tools);
  });

  if (expired) {
    test(`${appId}：時限在重啟期間過了，留一段時間後自動往下走`, async () => {
      const { game, reopenedAt, tools } = await playThen(appId, expireDeadlines);
      assert.equal(!!expired(tools.ps[0].of(game.event)[0]), false, '剛接回時還停在原本的步驟');
      await viewIs(tools.ps[0], game.event, expired);
      assert.ok(Date.now() - reopenedAt >= timing.resumeMinMs, '不會一接回就馬上時間到');
    });
  }
}
