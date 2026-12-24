// ================================================================
//  Socket 入口防護（lib/socketGuard）— 整合測試
//  確認 room 模組在每條連線都裝上防護：格式錯誤與洗事件會被擋在 handler 之前。
//  執行：node --test --test-force-exit tests/integration/socket-guard.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Server } = require('socket.io');
const { io: ioc } = require('socket.io-client');
const { makeMockDb } = require('../helpers/mockDb');
const { registerNamespace } = require('../../dots-boxes/index');
const EV = require('../../room/events');

let httpServer, io, port;
const clients = [];

before(async () => {
  httpServer = http.createServer();
  io = new Server(httpServer, { cors: { origin: '*' } });
  registerNamespace(io, makeMockDb());
  await new Promise(r => httpServer.listen(0, r));
  port = httpServer.address().port;
});

after(() => {
  clients.forEach(c => c.close());
  io.close();
  httpServer.close();
});

function connect() {
  const c = ioc(`http://localhost:${port}/dots-boxes`, { transports: ['websocket'], forceNew: true });
  clients.push(c);
  return new Promise(r => c.on('connect', () => r(c)));
}

const nextRoomError = c => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('timeout waiting for room:error')), 3000);
  c.once(EV.ROOM_ERROR, e => { clearTimeout(t); resolve(e); });
});

test('payload 不是物件 → BAD_PAYLOAD，handler 不執行', async () => {
  const c = await connect();
  const err = nextRoomError(c);
  c.emit(EV.ROOM_JOIN, 'not-an-object');
  assert.equal((await err).code, EV.ERR_BAD_PAYLOAD);
});

test('暱稱過長 → BAD_PAYLOAD（房間模組的身分檢查）', async () => {
  const c = await connect();
  const err = nextRoomError(c);
  c.emit(EV.ROOM_CREATE, { roomId: 'GUARD1', nickname: 'x'.repeat(50), playerId: 'p1', appId: 'dots-boxes' });
  assert.equal((await err).code, EV.ERR_BAD_PAYLOAD);
});

test('短時間洗事件 → RATE_LIMITED，連線仍保持', async () => {
  const c = await connect();
  const err = nextRoomError(c);
  for (let i = 0; i < 80; i++) c.emit('db:sync', { roomId: 'NOPE' });
  assert.equal((await err).code, EV.ERR_RATE_LIMITED);
  assert.equal(c.connected, true);
});
