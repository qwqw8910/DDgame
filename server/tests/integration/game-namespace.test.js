// ================================================================
//  遊戲 namespace 共用框架 — 預設的 hooks 與 actions（真 socket.io + 記憶體 Mock DB）
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/game-namespace.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Server } = require('socket.io');
const { io: ioc } = require('socket.io-client');
const { makeMockDb } = require('../helpers/mockDb');
const { createGameNamespace } = require('../../lib/gameNamespace');
const { GameError } = require('../../lib/gameError');
const EV = require('../../room/events');

let httpServer, io, port;
const clients = [];
const open = { a: true, b: true }; // 各 namespace 目前能不能入座

function register(name, extra = {}) {
  const kit = createGameNamespace(io, makeMockDb(), {
    path: `/${name}`, appId: name, prefix: name, GameError,
    newGame: () => ({ names: {} }),
    viewFor: (_roomId, _game, socket) => ({ me: socket.data.playerId, spectator: !!socket.data.isSpectator }),
    ...extra.spec,
  });
  const seatOpen = () => open[name];
  kit.register({ hooks: { canJoinAsPlayer: seatOpen, spectatorCanUpgrade: seatOpen, ...extra.hooks?.(kit) }, actions: extra.actions });
}

before(async () => {
  httpServer = http.createServer();
  io = new Server(httpServer);
  register('a', { spec: { spectatorsCanAct: true } });
  register('b', {
    hooks: kit => ({ onPlayerJoined(socket, roomId) { kit.ensureGame(roomId); socket.emit('b:custom'); } }),
    actions: { sync: ({ socket }) => socket.emit('b:custom-sync') },
  });
  // 逐一廣播事件的舊遊戲：沒有前綴、沒有整份視圖、client 不帶 roomId
  const plain = createGameNamespace(io, makeMockDb(), {
    path: '/plain', appId: 'plain', prefix: '', GameError, newGame: () => ({}), roomIdOptional: true,
  });
  plain.register({ actions: {
    ping: ({ roomId, socket }) => socket.emit('pong', { roomId }),
    host_only: { host: '只有房主可以', run: ({ socket }) => socket.emit('done') },
  } });
  await new Promise(r => httpServer.listen(0, r));
  port = httpServer.address().port;
});

after(() => {
  clients.forEach(c => c.close());
  io.close();
  httpServer.close();
});

async function client(name, id) {
  const socket = ioc(`http://localhost:${port}/${name}`, { transports: ['websocket'], reconnection: false, forceNew: true });
  clients.push(socket);
  const p = { id, socket, events: [], views: [] };
  socket.onAny((ev, data) => { p.events.push(ev); if (ev === `${name}:state`) p.views.push(data); });
  await new Promise(r => socket.on('connect', r));
  return p;
}

async function until(fn, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < 5000) {
    if (fn()) return;
    await new Promise(r => setTimeout(r, 10));
  }
  throw new Error(`timeout waiting for ${label}`);
}

const create = (name, p, roomId) => p.socket.emit(EV.ROOM_CREATE, { roomId, nickname: p.id, playerId: p.id, maxPlayers: 4, appId: name });
const join = (p, roomId) => p.socket.emit(EV.ROOM_JOIN, { roomId, nickname: p.id, playerId: p.id });

test('遊戲沒定義時：加入、觀戰者 sync、升格為玩家都會推送視圖', async () => {
  const roomId = 'GN0001';
  const host = await client('a', 'host');
  create('a', host, roomId);
  await until(() => host.views.length === 1, '建房後的視圖');

  open.a = false;
  const guest = await client('a', 'guest');
  join(guest, roomId);
  await until(() => guest.events.includes(EV.ROOM_JOIN_ACK), '觀戰者 join-ack');
  assert.equal(guest.views.length, 0, '觀戰者加入不會觸發 onPlayerJoined');
  guest.socket.emit('a:sync', { roomId });
  await until(() => guest.views.length === 1, 'sync 後的視圖');
  assert.deepEqual(guest.views[0], { me: 'guest', spectator: true });

  open.a = true;
  guest.socket.emit(EV.ROOM_SPECTATOR_JOIN, { roomId });
  await until(() => guest.views.at(-1)?.spectator === false, '升格後的視圖');
});

test('遊戲有定義時：完全取代預設行為', async () => {
  const roomId = 'GN0002';
  const host = await client('b', 'host');
  create('b', host, roomId);
  await until(() => host.events.includes('b:custom'), '自訂 onPlayerJoined');
  host.socket.emit('b:sync', { roomId });
  await until(() => host.events.includes('b:custom-sync'), '自訂 sync');
  assert.equal(host.views.length, 0, '預設的推送不會再執行');
});

test('沒有前綴、沒有 viewFor 的遊戲：不推送視圖，沒帶 roomId 就用目前的房間', async () => {
  const roomId = 'GN0003';
  const host = await client('plain', 'host');
  host.socket.emit('ping', {}); // 還沒進房：忽略
  create('plain', host, roomId);
  await until(() => host.events.includes(EV.ROOM_JOIN_ACK), 'join-ack');
  const guest = await client('plain', 'guest');
  join(guest, roomId);
  await until(() => guest.events.includes(EV.ROOM_JOIN_ACK), 'join-ack');

  const got = [];
  guest.socket.on('pong', d => got.push(d));
  guest.socket.on('error', d => got.push(d));
  guest.socket.emit('ping', {});
  guest.socket.emit('ping', { roomId: 'OTHER' }); // 別的房間：忽略
  guest.socket.emit('host_only');
  await until(() => got.length === 2, '回應');
  assert.deepEqual(got, [{ roomId }, { code: 'FORBIDDEN', message: '只有房主可以' }]);
  assert.equal([...host.events, ...guest.events].includes('state'), false);
});
