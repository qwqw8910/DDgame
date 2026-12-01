// ================================================================
//  月夜村莊（狼人殺）— 整合測試（真 socket.io + 記憶體 Mock DB + 測試機器人）
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/werewolf.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Server } = require('socket.io');
const { io: ioc } = require('socket.io-client');
const { registerNamespace } = require('../../werewolf/index');
const L = require('../../werewolf/gameLogic');

L.config.timeScale = 0.005; // 整局加速：夜晚每步約 0.1 秒、機器人幾毫秒內行動

// ── Mock DB（rooms / players 兩張表）────────────────────────────
function makeMockDb() {
  const rooms = {};
  const players = {};
  return {
    _players: players,
    from(table) {
      if (table === 'rooms') {
        return {
          select: () => ({ eq: (_c, id) => ({ maybeSingle: async () => ({ data: rooms[id] ?? null }) }) }),
          insert: (data) => { rooms[data.id] = data; return Promise.resolve({ error: null }); },
          update: (u) => ({ eq: (_c, id) => { if (rooms[id]) Object.assign(rooms[id], u); return Promise.resolve({}); } }),
        };
      }
      return {
        select: () => ({
          eq: (_c, roomId) => ({
            order: () => Promise.resolve({
              data: Object.values(players).filter(p => p.room_id === roomId), error: null,
            }),
          }),
        }),
        upsert: (data) => {
          players[data.id] = { ...(players[data.id] || {}), ...data };
          return { select: () => ({ single: async () => ({ data: players[data.id], error: null }) }) };
        },
        update: (u) => ({ eq: (_c, id) => { if (players[id]) Object.assign(players[id], u); return Promise.resolve({}); } }),
        delete: () => { const f = {}; const q = { eq: (c, v) => { f[c] = v; return q; }, then: (res, rej) => { const p = players[f.id]; if (p && (f.room_id === undefined || p.room_id === f.room_id)) delete players[f.id]; return Promise.resolve({ error: null }).then(res, rej); } }; return q; },
      };
    },
  };
}

let httpServer, io, port, db;
const clients = [];

before(async () => {
  httpServer = http.createServer();
  io = new Server(httpServer, { cors: { origin: '*' } });
  db = makeMockDb();
  registerNamespace(io, db);
  await new Promise(r => httpServer.listen(0, r));
  port = httpServer.address().port;
});

after(() => {
  clients.forEach(c => c.close());
  io.close();
  httpServer.close();
});

async function connect(name) {
  const socket = ioc(`http://localhost:${port}/werewolf`, {
    transports: ['websocket'], reconnection: false, forceNew: true,
  });
  clients.push(socket);
  const p = { name, id: `id-${name}`, socket, view: null, ack: null, errors: [], leaked: [] };
  socket.on('ww:state', (v) => {
    p.view = v;
    // 隱私：結算前，座位上不得出現他人角色
    if (v.phase !== 'finished') {
      for (const s of v.seats) if (s.role && s.id !== p.id) p.leaked.push(`${v.phase}:${s.id}=${s.role}`);
    }
  });
  socket.on('ww:error', e => p.errors.push(e));
  socket.on('room:join-ack', a => { p.ack = a; });
  await new Promise(r => socket.on('connect', r));
  return p;
}

const until = async (fn, label = 'condition', ms = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fn()) return;
    await new Promise(r => setTimeout(r, 15));
  }
  throw new Error(`timeout waiting for ${label}`);
};

test('人數不足 / 非房主：不能開始', async () => {
  const roomId = 'WW0001';
  const [a, b] = await Promise.all(['a1', 'b1'].map(connect));
  a.socket.emit('room:create', { roomId, nickname: 'a1', playerId: a.id, maxPlayers: 6, appId: 'werewolf' });
  await until(() => a.ack, 'host ack');
  b.socket.emit('room:join', { roomId, nickname: 'b1', playerId: b.id });
  await until(() => b.ack, 'b ack');
  await until(() => b.view?.phase === 'lobby', 'lobby view');

  b.socket.emit('ww:start', { roomId });
  await until(() => b.errors.length, 'forbidden');
  assert.equal(b.errors[0].code, 'FORBIDDEN');

  a.socket.emit('ww:start', { roomId });
  await until(() => a.errors.length, 'bad count');
  assert.equal(a.errors[0].code, 'BAD_COUNT');
  assert.equal(a.view.phase, 'lobby');
});

test('單人 + 機器人完整一局：開局 → 夜晚 → 白天 → … → 結算，全程不外洩他人角色', async () => {
  const roomId = 'WW0002';
  const a = await connect('solo');
  a.socket.emit('room:create', { roomId, nickname: 'solo', playerId: a.id, maxPlayers: 6, appId: 'werewolf' });
  await until(() => a.ack, 'host ack');
  await until(() => a.view?.phase === 'lobby', 'lobby');
  assert.equal(a.view.devBots, true);

  a.socket.emit('ww:bots', { roomId, size: 6 });
  await until(() => a.view.bots.length === 5, 'bots');
  a.socket.emit('ww:settings', { roomId, winMode: 'edge', speakSeconds: 30 });
  await until(() => a.view.settings.winMode === 'edge', 'settings');

  a.socket.emit('ww:start', { roomId });
  await until(() => a.view.phase === 'dealing', 'dealing');
  assert.equal(a.view.seats.length, 6);
  assert.ok(a.view.me.role, '自己看得到自己的角色');
  assert.equal(a.view.me.id, a.id);

  const seen = new Set();
  const track = setInterval(() => { if (a.view) seen.add(a.view.phase); }, 5);
  await until(() => a.view.phase === 'finished', 'finished', 60000).catch((err) => {
    const v = a.view;
    throw new Error(`${err.message}（停在 phase=${v.phase} round=${v.round} endsAt-now=${v.endsAt ? v.endsAt - Date.now() : null} 存活=${v.seats.filter(s => s.alive).length} errors=${JSON.stringify(a.errors)}）`);
  });
  clearInterval(track);

  assert.ok(seen.has('night'), '有進入夜晚');
  assert.deepEqual(a.leaked, [], '結算前不得出現他人角色');
  const r = a.view.result;
  assert.ok(['good', 'wolf'].includes(r.winner));
  assert.equal(Object.keys(r.roles).length, 6);
  assert.ok(r.log.some(l => l.t === 'night'));
  assert.ok(a.view.seats.every(s => s.role), '結算後公開全部身份');
  // 勝方真人 +1
  if (r.winnerIds.includes(a.id)) assert.equal(db._players[a.id].score, 1);
  else assert.ok(!db._players[a.id].score);

  // 再來一局 → 回大廳，保留機器人與設定
  a.socket.emit('ww:again', { roomId });
  await until(() => a.view.phase === 'lobby', 'back to lobby');
  assert.equal(a.view.bots.length, 5);
  assert.equal(a.view.settings.winMode, 'edge');
});
