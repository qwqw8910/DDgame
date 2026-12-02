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

// ── 4 人局 ─────────────────────────────────────────────────────
// 房主先把人數改成 4，其餘人才入座（先進來的人在 2 人局座位滿時會變成觀戰者）
async function makeRoom4(roomId) {
  const a = await connect('a');
  a.socket.emit('room:create', { roomId, nickname: a.name, playerId: a.id, maxPlayers: 4, appId: 'quoridor' });
  await until(() => a.ack, 'host ack');
  emit(roomId, a, 'qd:set-options', { options: { players: 4 } });
  await until(() => a.view?.options?.players === 4, 'options 4');
  const rest = [];
  for (const n of ['b', 'c', 'd']) {
    const p = await join(roomId, n);
    assert.equal(p.ack.type, 'player', `${n} 應入座`);
    rest.push(p);
  }
  const ps = [a, ...rest];
  await until(() => ps.every(p => p.view?.phase === 'waiting'), 'waiting views');
  return ps;
}

test('4 人完整流程：順序 0→2→1→3、中途投降（局繼續、擋板保留）、重連補發視圖、觀戰者不能操作、離開房間、最後一人獲勝', async () => {
  const roomId = 'QD0006';
  const [a, b, c, d] = await makeRoom4(roomId);
  const all = [a, b, c, d];
  emit(roomId, a, 'qd:start');
  await until(() => all.every(p => p.view.phase === 'playing'), '4p playing');

  // 房間名單順序 a,b,c,d → 第一局座位 0,1,2,3；起點 下／上／左／右
  const seatOf = { 0: a, 1: b, 2: c, 3: d };
  assert.deepEqual(all.map(p => p.view.mySeat), [0, 1, 2, 3]);
  assert.deepEqual(a.view.pawns, [{ r: 8, c: 4 }, { r: 0, c: 4 }, { r: 4, c: 0 }, { r: 4, c: 8 }]);
  assert.deepEqual(a.view.goals, ['top', 'bottom', 'right', 'left']);
  assert.deepEqual(a.view.wallsLeft, [5, 5, 5, 5]);
  assert.equal(a.view.turn, 0);

  // 觀戰者中途進來：看得到盤面，但不能操作
  const e = await join(roomId, 'e');
  assert.equal(e.ack.type, 'spectator');
  emit(roomId, e, 'qd:sync'); // 觀戰者不會觸發 onPlayerJoined，前端在 join-ack 後主動索取視圖
  await until(() => e.view?.phase === 'playing', 'spectator view');
  assert.equal(e.view.mySeat, -1);
  emit(roomId, e, 'qd:move', { to: cell(7, 4) });
  emit(roomId, e, 'qd:wall', { wall: { r: 0, c: 0, o: 'h' } });
  emit(roomId, e, 'qd:resign');
  await until(() => e.errors.filter(x => x.code === 'NOT_PLAYER').length >= 2, 'spectator rejected');
  assert.equal(a.view.moveCount, 0);

  const act = async (seat, ev, data, expectCount) => {
    assert.equal(a.view.turn, seat, `應輪到座位 ${seat}`);
    emit(roomId, seatOf[seat], ev, data);
    await until(() => a.view.moveCount === expectCount, `move ${expectCount}`);
  };

  // 非輪到的人出手被拒
  emit(roomId, d, 'qd:move', { to: cell(4, 7) });
  await until(() => d.errors.some(x => x.code === 'NOT_YOUR_TURN'), 'out of turn rejected');

  // 第一輪：順序 下(0) → 左(2) → 上(1) → 右(3) → 下(0)
  await act(0, 'qd:move', { to: cell(7, 4) }, 1);
  await act(2, 'qd:wall', { wall: { r: 3, c: 3, o: 'h' } }, 2);
  await act(1, 'qd:move', { to: cell(1, 4) }, 3);
  await act(3, 'qd:move', { to: cell(4, 7) }, 4);
  assert.equal(a.view.turn, 0);
  assert.equal(a.view.hWalls[3 * 8 + 3], 2, '擋板記著是座位 2 放的');
  assert.equal(a.view.wallsLeft[2], 4);
  assert.ok(a.view.legalMoves.length > 0 && b.view.legalMoves.length === 0, '只有輪到的人收到 legalMoves');

  // 第二輪：座位 0 走完，座位 1 在不是自己回合時投降 → 局繼續，順序略過他
  await act(0, 'qd:move', { to: cell(6, 4) }, 5);
  emit(roomId, b, 'qd:resign');
  await until(() => a.view.active[1] === false, 'seat 1 out');
  assert.equal(a.view.phase, 'playing');
  assert.equal(a.view.pawns[1], null, '棋子退場');
  assert.equal(a.view.hWalls[3 * 8 + 3], 2, '座位 2 的擋板仍在');
  assert.equal(a.view.turn, 2, '輪次不受影響');
  assert.equal(e.view.active[1], false, '觀戰者也看到退場');
  emit(roomId, b, 'qd:move', { to: cell(1, 3) });
  await until(() => b.errors.some(x => x.code === 'NOT_YOUR_TURN'), 'resigned seat cannot act');

  await act(2, 'qd:move', { to: cell(4, 1) }, 6);
  assert.equal(a.view.turn, 3, '座位 1 已退場 → 2 之後直接是 3');

  // 退場者斷線重連：補發視圖，仍是座位 1、退場狀態、擋板還在
  b.socket.close();
  await until(() => a.view.online[b.id] === false, 'b offline');
  const b2 = await connect('b2');
  b2.id = b.id;
  b2.socket.emit('room:join', { roomId, nickname: b.name, playerId: b.id });
  await until(() => b2.view?.phase === 'playing', 'view re-sent');
  assert.equal(b2.ack.type, 'reconnect');
  assert.equal(b2.view.mySeat, 1);
  assert.equal(b2.view.active[1], false);
  assert.equal(b2.view.hWalls[3 * 8 + 3], 2);
  assert.deepEqual(b2.view.legalMoves, []);

  // 座位 3 直接離開房間：同樣退場；輪次換到座位 0
  await new Promise(r => d.socket.emit('room:leave', r));
  await until(() => a.view.active[3] === false, 'seat 3 out by leave');
  assert.equal(a.view.phase, 'playing');
  assert.equal(a.view.turn, 0);
  assert.deepEqual(a.view.active, [true, false, true, false]);

  // 剩 0 與 2：輪流走一步後，座位 2 也離開 → 座位 0 獲勝
  await act(0, 'qd:move', { to: cell(5, 4) }, 7);
  assert.equal(a.view.turn, 2);
  await new Promise(r => c.socket.emit('room:leave', r));
  await until(() => a.view.phase === 'finished', 'finished by last standing');
  assert.equal(a.view.winner, 0);
  assert.equal(a.view.endReason, 'leave');
  assert.equal(e.view.winner, 0);
  await until(() => e.canJoin, 'spectator offered a seat');
});

test('4 人局走到對邊獲勝；回大廳再開一局，先手輪轉', async () => {
  const roomId = 'QD0007';
  const ps = await makeRoom4(roomId);
  const [a] = ps;
  emit(roomId, a, 'qd:start');
  await until(() => ps.every(p => p.view.phase === 'playing'), 'playing');
  const firstGame = a.view.players[0];
  assert.equal(firstGame, a.id);

  // 每人朝自己的目標邊走：挑能讓「目標軸座標」最靠近目標邊的合法落點（含跳棋）
  const score = { top: i => Math.floor(i / 9), bottom: i => -Math.floor(i / 9), left: i => i % 9, right: i => -(i % 9) };
  let guard = 0;
  while (a.view.phase === 'playing' && guard++ < 300) {
    const turn = a.view.turn;
    const p = ps.find(x => x.view.mySeat === turn);
    const f = score[a.view.goals[turn]];
    const before = a.view.moveCount;
    const pick = [...p.view.legalMoves].sort((x, y) => f(x) - f(y) || x - y)[0];
    emit(roomId, p, 'qd:move', { to: pick });
    await until(() => a.view.moveCount === before + 1 || a.view.phase === 'finished', 'move applied');
  }
  assert.equal(a.view.phase, 'finished', '應在步數上限內分出勝負');
  assert.equal(a.view.endReason, 'goal');
  const w = a.view.winner;
  const wp = a.view.pawns[w];
  const goal = a.view.goals[w];
  assert.ok(goal === 'top' ? wp.r === 0 : goal === 'bottom' ? wp.r === 8 : goal === 'left' ? wp.c === 0 : wp.c === 8, '贏家站在自己的目標邊');
  assert.deepEqual(a.view.legalMoves, []);

  emit(roomId, ps[2], 'qd:restart');
  await until(() => ps.every(p => p.view.phase === 'waiting'), 'back to lobby');
  assert.equal(a.view.options.players, 4, '人數設定保留');
  emit(roomId, a, 'qd:start');
  await until(() => ps.every(p => p.view.phase === 'playing'), 'second game');
  assert.notEqual(a.view.players[0], firstGame, '先手輪轉');
  assert.equal(a.view.turn, 0);
  assert.deepEqual(a.view.wallsLeft, [5, 5, 5, 5]);
  assert.ok(a.view.hWalls.every(x => x === -1), '盤面已重置');
});
