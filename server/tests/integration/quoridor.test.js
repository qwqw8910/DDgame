// ================================================================
//  步步為營 — 整合測試（真 socket.io + 記憶體 Mock DB）
//  執行：node --test --test-force-exit tests/integration/quoridor.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Server } = require('socket.io');
const { io: ioc } = require('socket.io-client');
const { registerNamespace } = require('../../quoridor/index');

// ── Mock DB（rooms / players 兩張表）────────────────────────────
function makeMockDb() {
  const rooms = {};
  const players = {};
  return {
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

async function connect(name) {
  const socket = ioc(`http://localhost:${port}/quoridor`, {
    transports: ['websocket'], reconnection: false, forceNew: true,
  });
  clients.push(socket);
  const p = { name, id: `id-${name}`, socket, view: null, ack: null, errors: [], canJoin: false };
  socket.on('qd:state', v => { p.view = v; });
  socket.on('qd:error', e => p.errors.push(e));
  socket.on('room:join-ack', a => { p.ack = a; });
  socket.on('room:spectator-can-join', () => { p.canJoin = true; });
  await new Promise(r => socket.on('connect', r));
  return p;
}

const until = async (fn, label = 'condition', ms = 4000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fn()) return;
    await new Promise(r => setTimeout(r, 15));
  }
  throw new Error(`timeout waiting for ${label}`);
};

async function makeRoom(roomId, names) {
  const ps = await Promise.all(names.map(connect));
  const [host, ...rest] = ps;
  host.socket.emit('room:create', { roomId, nickname: host.name, playerId: host.id, maxPlayers: 4, appId: 'quoridor' });
  await until(() => host.ack, 'host ack');
  for (const p of rest) {
    p.socket.emit('room:join', { roomId, nickname: p.name, playerId: p.id });
    await until(() => p.ack, `${p.name} ack`);
  }
  await until(() => ps.every(p => p.view?.phase === 'waiting'), 'waiting views');
  return ps;
}

async function join(roomId, name) {
  const c = await connect(name);
  c.socket.emit('room:join', { roomId, nickname: c.name, playerId: c.id });
  await until(() => c.ack, `${name} ack`);
  return c;
}

const emit = (roomId, p, ev, data = {}) => p.socket.emit(ev, { roomId, ...data });
const cell = (r, c) => r * 9 + c;

test('完整一局：設定 → 開局 → 走子／放板／被拒 → 抵達底線 → 回大廳換先手', async () => {
  const roomId = 'QD0001';
  const [a, b] = await makeRoom(roomId, ['a', 'b']);

  emit(roomId, b, 'qd:set-options', { options: { players: 2 } });
  await until(() => b.errors.some(e => e.code === 'FORBIDDEN'), 'non-host options rejected');
  emit(roomId, b, 'qd:start');
  await until(() => b.errors.length === 2, 'non-host start rejected');

  emit(roomId, a, 'qd:start');
  await until(() => [a, b].every(p => p.view.phase === 'playing'), 'playing');
  assert.equal(a.view.mySeat + b.view.mySeat, 1);
  assert.deepEqual(a.view.pawns, [{ r: 8, c: 4 }, { r: 0, c: 4 }]);
  assert.deepEqual(a.view.wallsLeft, [10, 10]);

  const byId = { [a.id]: a, [b.id]: b };
  const cur = () => byId[a.view.players[a.view.turn]];
  const other = () => byId[a.view.players[1 - a.view.turn]];

  // 只有輪到的人收到 legalMoves
  assert.ok(cur().view.legalMoves.length > 0);
  assert.deepEqual(other().view.legalMoves, []);

  const wrong = other();
  emit(roomId, wrong, 'qd:move', { to: cell(1, 4) });
  await until(() => wrong.errors.some(e => e.code === 'NOT_YOUR_TURN'), 'wrong turn rejected');

  // 非法落點被拒、不換人
  const first = cur();
  emit(roomId, first, 'qd:move', { to: cell(0, 0) });
  await until(() => first.errors.some(e => e.code === 'ILLEGAL_MOVE'), 'illegal move rejected');
  assert.equal(a.view.moveCount, 0);

  // 座位 0 放一片板；座位 1 對同位置放板 → 重疊被拒
  emit(roomId, first, 'qd:wall', { wall: { r: 3, c: 3, o: 'h' } });
  await until(() => a.view.moveCount === 1, 'wall placed');
  assert.equal(a.view.hWalls[3 * 8 + 3], 0);
  assert.equal(a.view.wallsLeft[0], 9);
  const second = cur();
  emit(roomId, second, 'qd:wall', { wall: { r: 3, c: 3, o: 'v' } });
  await until(() => second.errors.some(e => e.code === 'WALL_OVERLAP'), 'overlap rejected');
  assert.equal(a.view.moveCount, 1);

  // 之後雙方都只走子（挑 legalMoves 中最靠近自己目標的一步）
  let guard = 0;
  while (a.view.phase === 'playing' && guard++ < 100) {
    const p = cur();
    const prev = a.view.moveCount;
    const goalTop = p.view.goals[p.view.mySeat] === 'top';
    const pick = [...p.view.legalMoves].sort((x, y) => (goalTop ? x - y : y - x))[0];
    emit(roomId, p, 'qd:move', { to: pick });
    await until(() => a.view.moveCount === prev + 1 || a.view.phase === 'finished', 'move applied');
  }
  assert.equal(a.view.phase, 'finished');
  assert.equal(a.view.endReason, 'goal');
  const w = a.view.winner;
  const wp = a.view.pawns[w];
  assert.ok(a.view.goals[w] === 'top' ? wp.r === 0 : wp.r === 8, '贏家站在目標邊');

  const firstBefore = a.view.players[0];
  emit(roomId, b, 'qd:restart');
  await until(() => a.view.phase === 'waiting', 'back to lobby');
  emit(roomId, a, 'qd:start');
  await until(() => a.view.phase === 'playing', 'second game');
  assert.notEqual(a.view.players[0], firstBefore, '先手應交換');
});

test('第 3 人成為觀戰者（max_players=4 但 2 人局座位已滿）、不能下；玩家投降後對手獲勝', async () => {
  const roomId = 'QD0002';
  const [a, b] = await makeRoom(roomId, ['a', 'b']);
  const c = await join(roomId, 'c');
  assert.equal(c.ack.type, 'spectator');

  emit(roomId, a, 'qd:start');
  await until(() => c.view?.phase === 'playing', 'spectator sees game');
  assert.equal(c.view.mySeat, -1);
  assert.deepEqual(c.view.legalMoves, []);

  emit(roomId, c, 'qd:move', { to: cell(7, 4) });
  await until(() => c.errors.some(e => e.code === 'NOT_PLAYER'), 'spectator cannot move');
  emit(roomId, c, 'qd:wall', { wall: { r: 0, c: 0, o: 'h' } });
  await until(() => c.errors.filter(e => e.code === 'NOT_PLAYER').length === 2, 'spectator cannot wall');

  const loser = a.view.mySeat === 0 ? a : b;
  emit(roomId, loser, 'qd:resign');
  await until(() => c.view.phase === 'finished', 'finished');
  assert.equal(c.view.winner, 1 - loser.view.mySeat);
  assert.equal(c.view.endReason, 'resign');
});

test('進行中玩家離開 → 對手獲勝，觀戰者收到可入座通知', async () => {
  const roomId = 'QD0003';
  const [a, b] = await makeRoom(roomId, ['a', 'b']);
  const c = await join(roomId, 'c');
  emit(roomId, a, 'qd:start');
  await until(() => b.view.phase === 'playing', 'playing');

  await new Promise(r => b.socket.emit('room:leave', r));
  await until(() => a.view.phase === 'finished', 'finished by leave');
  assert.equal(a.view.endReason, 'leave');
  assert.equal(a.view.winner, a.view.mySeat);
  await until(() => c.canJoin, 'spectator offered seat');
});

test('斷線重連：座位保留、重連後補發視圖（含自己的 legalMoves）', async () => {
  const roomId = 'QD0004';
  const [a, b] = await makeRoom(roomId, ['a', 'b']);
  emit(roomId, a, 'qd:start');
  await until(() => b.view.phase === 'playing', 'playing');
  const mover = a.view.mySeat === 0 ? a : b;
  const waiter = mover === a ? b : a;
  emit(roomId, mover, 'qd:move', { to: cell(7, 4) });
  await until(() => waiter.view.moveCount === 1, 'one move');

  waiter.socket.close();
  await until(() => mover.view.online[waiter.id] === false, 'offline flag');
  assert.equal(mover.view.phase, 'playing', '斷線不判輸');

  const back = await connect('re');
  back.id = waiter.id;
  back.socket.emit('room:join', { roomId, nickname: waiter.name, playerId: waiter.id });
  await until(() => back.view?.phase === 'playing', 'view re-sent');
  assert.equal(back.ack.type, 'reconnect');
  assert.equal(back.view.mySeat, waiter.view.mySeat);
  assert.equal(back.view.moveCount, 1);
  assert.ok(back.view.legalMoves.length > 0, '輪到他，重連後應拿到 legalMoves');
});

test('人數設定：4 人局未滿不能開、不能改成少於已入座人數；補滿後能開', async () => {
  const roomId = 'QD0005';
  const [a, b] = await makeRoom(roomId, ['a', 'b']);
  emit(roomId, a, 'qd:set-options', { options: { players: 4 } });
  await until(() => a.view.options.players === 4, 'options 4');
  emit(roomId, a, 'qd:start');
  await until(() => a.errors.some(e => e.code === 'NEED_PLAYERS'), 'need 4 players');

  const c = await join(roomId, 'c');
  assert.equal(c.ack.type, 'player');

  emit(roomId, a, 'qd:set-options', { options: { players: 2 } });
  await until(() => a.errors.some(e => e.code === 'TOO_MANY_PLAYERS'), 'cannot shrink below seated');
  assert.equal(a.view.options.players, 4);

  const d = await join(roomId, 'd');
  assert.equal(d.ack.type, 'player');
  emit(roomId, a, 'qd:start');
  await until(() => [a, b, c, d].every(p => p.view?.phase === 'playing'), '4p playing');
  assert.equal(a.view.pawns.length, 4);
  assert.deepEqual(a.view.wallsLeft, [5, 5, 5, 5]);
  assert.equal(new Set([a, b, c, d].map(p => p.view.mySeat)).size, 4);
});
