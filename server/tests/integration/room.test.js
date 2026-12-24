// ================================================================
//  server/tests/integration/room.test.js
//  統一房間模組 整合測試（node:test + socket.io-client）
//
//  完全在記憶體中執行（Mock DB，不需要 Supabase）。
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/room.test.js
// ================================================================
'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const { Server } = require('socket.io');
const { io: ioc } = require('socket.io-client');
const { registerRoomHandlers, CONNECTION_STATE_RECOVERY } = require('../../room/index');

// ── 工具 ────────────────────────────────────────────────────────

function uuid() {
  return crypto.randomUUID();
}

function waitFor(socket, event, timeout = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`waitFor("${event}") timeout`)),
      timeout
    );
    socket.once(event, data => { clearTimeout(timer); resolve(data); });
  });
}

// 等連線完成：同時建立多個 client 時，後面那個可能在掛上監聽前就已經連上，
// 只用 once('connect') 會錯過事件而逾時，所以已連上就直接 resolve
function connected(socket, timeout = 4000) {
  return socket.connected ? Promise.resolve() : waitFor(socket, 'connect', timeout);
}

function waitForEither(socket, eventA, eventB, timeout = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`waitForEither("${eventA}","${eventB}") timeout`)),
      timeout
    );
    const done = (which, data) => {
      clearTimeout(timer);
      socket.off(eventA, handlerA);
      socket.off(eventB, handlerB);
      resolve({ which, data });
    };
    const handlerA = data => done(eventA, data);
    const handlerB = data => done(eventB, data);
    socket.on(eventA, handlerA);
    socket.on(eventB, handlerB);
  });
}

// ── Mock DB ──────────────────────────────────────────────────────

function makeMockDb() {
  const rooms   = {};
  const players = {};

  const noopQuery = {
    select: function() { return this; },
    eq:     function() { return this; },
    order:  function() { return this; },
    update: function() { return { eq: () => ({ select: () => ({ single: async () => ({ data: {}, error: null }) }) }) }; },
    upsert: function(_data, _opts) {
      // 實際回傳需要 .select().single()，這裡回傳可 chain 的 mock
      return {
        select: () => ({
          single: async () => ({ data: _data, error: null }),
        }),
      };
    },
    insert: function(_data) {
      return { select: () => ({ single: async () => ({ data: _data, error: null }) }) };
    },
    delete: function() { return { eq: () => Promise.resolve({ error: null }) }; },
    maybeSingle: async function() { return { data: null }; },
    single:      async function() { return { data: null, error: null }; },
  };

  // 完整的 chainable DB mock（rooms / players 兩張表）
  return {
    _rooms:   rooms,
    _players: players,

    from(table) {
      if (table === 'rooms') {
        return {
          select: (_cols) => ({
            eq: (_col, id) => ({
              maybeSingle: async () => ({ data: rooms[id] ?? null }),
              single:      async () => ({ data: rooms[id] ?? null, error: rooms[id] ? null : new Error('not found') }),
            }),
          }),
          insert: (data) => {
            if (rooms[data.id]) {
              const error = { code: '23505', message: 'duplicate key value violates unique constraint' };
              return { error, select: () => ({ single: async () => ({ data: null, error }) }) };
            }
            rooms[data.id] = data;
            return { error: null, select: () => ({ single: async () => ({ data, error: null }) }) };
          },
          update: (updates) => ({
            eq: (_col, id) => {
              if (rooms[id]) rooms[id] = { ...rooms[id], ...updates };
              return {
                select: () => ({ single: async () => ({ data: rooms[id] ?? null, error: null }) }),
              };
            },
          }),
        };
      }

      if (table === 'players') {
        return {
          select: (_cols) => ({
            eq: (_col, roomId) => ({
              order: (_col) => {
                const list = Object.values(players).filter(p => p.room_id === roomId)
                  .sort((a, b) => a.join_order - b.join_order);
                return Promise.resolve({ data: list, error: null });
              },
            }),
          }),
          upsert: (data, _opts) => {
            players[data.id] = { ...(players[data.id] || {}), ...data };
            return { select: () => ({ single: async () => ({ data: players[data.id], error: null }) }) };
          },
          update: (updates) => ({
            eq: (_col, id) => {
              if (players[id]) players[id] = { ...players[id], ...updates };
              return {
                select: () => ({ single: async () => ({ data: players[id] ?? null, error: null }) }),
              };
            },
          }),
          // 支援 .eq('id', x).eq('room_id', r) 串接；await 時才真正刪除
          delete: () => {
            const f = {};
            const q = {
              eq: (c, v) => { f[c] = v; return q; },
              then: (res, rej) => {
                const p = players[f.id];
                if (p && (f.room_id === undefined || p.room_id === f.room_id)) delete players[f.id];
                return Promise.resolve({ error: null }).then(res, rej);
              },
            };
            return q;
          },
        };
      }

      return noopQuery;
    },
  };
}

// ── 測試伺服器 setup ──────────────────────────────────────────────

let httpServer;
let io;
let PORT;
let db;
let roomCache;

before(async () => {
  httpServer = http.createServer();
  io = new Server(httpServer, { cors: { origin: '*' }, connectionStateRecovery: CONNECTION_STATE_RECOVERY });

  db = makeMockDb();
  ({ roomCache } = registerRoomHandlers(io, db, {
    minPlayers: 2,
    canJoinAsPlayer: () => true,
    buildGameState:  () => null,
  }));

  await new Promise(res => httpServer.listen(0, res));
  PORT = httpServer.address().port;
});

after(() => {
  io.close();
  httpServer.close();
});

function makeClient() {
  return ioc(`http://localhost:${PORT}`, {
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
  });
}

async function connectClient() {
  const c = makeClient();
  await connected(c);
  return c;
}

// ── 工具：在 DB 直接建好房間供測試使用 ──────────────────────────
function seedRoom(roomId, hostId) {
  db._rooms[roomId] = {
    id:             roomId,
    host_player_id: hostId,
    max_players:    6,
    status:         'waiting',
    app_id:         'test',
    updated_at:     new Date().toISOString(),
  };
}

// ================================================================
describe('room:create', () => {
  test('建立房間 → 收到 room:join-ack，type=player', async () => {
    const c = await connectClient();
    try {
      const roomId   = uuid().slice(0, 6).toUpperCase();
      const playerId = uuid();
      const ackP = waitFor(c, 'room:join-ack');
      c.emit('room:create', { roomId, nickname: 'Host', playerId, maxPlayers: 4, appId: 'test' });
      const ack = await ackP;
      assert.equal(ack.type, 'player');
      assert.equal(ack.room.id, roomId);
      assert.equal(ack.myPlayerId, playerId);
      assert.equal(ack.players.length, 1);
      assert.equal(ack.players[0].nickname, 'Host');
    } finally {
      c.disconnect();
    }
  });

  test('建立房間後 roomCache 含此房間', async () => {
    const c = await connectClient();
    try {
      const roomId   = uuid().slice(0, 6).toUpperCase();
      const playerId = uuid();
      c.emit('room:create', { roomId, nickname: 'Host', playerId, maxPlayers: 4, appId: 'test' });
      await waitFor(c, 'room:join-ack');
      const entry = roomCache.getEntry(roomId);
      assert.ok(entry, 'cache 應有此房間');
      assert.equal(entry.room.host_player_id, playerId);
    } finally {
      c.disconnect();
    }
  });
});

// ================================================================
describe('room:join — 新玩家', () => {
  test('加入後收到 room:join-ack（type=player），房間廣播 room:players-updated', async () => {
    const hostC   = await connectClient();
    const guestC  = await connectClient();
    const roomId  = uuid().slice(0, 6).toUpperCase();
    const hostId  = uuid();
    const guestId = uuid();

    try {
      // 房主建立
      hostC.emit('room:create', { roomId, nickname: 'Host', playerId: hostId, maxPlayers: 6, appId: 'test' });
      await waitFor(hostC, 'room:join-ack');

      // Guest 加入
      const ackP        = waitFor(guestC, 'room:join-ack');
      const updatedHostP = waitFor(hostC,  'room:players-updated');

      guestC.emit('room:join', { roomId, nickname: 'Guest', playerId: guestId });
      const [ack, updated] = await Promise.all([ackP, updatedHostP]);

      assert.equal(ack.type, 'player');
      assert.equal(ack.players.length, 2);
      assert.equal(updated.players.length, 2);
    } finally {
      hostC.disconnect();
      guestC.disconnect();
    }
  });

  test('暱稱重複 → room:error (NICKNAME_TAKEN)', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Alice', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');

      const errP = waitFor(c2, 'room:error');
      c2.emit('room:join', { roomId, nickname: 'Alice', playerId: id2 });
      const err = await errP;
      assert.equal(err.code, 'NICKNAME_TAKEN');
    } finally {
      c1.disconnect();
      c2.disconnect();
    }
  });

  test('房間不存在 → room:error (ROOM_NOT_FOUND)', async () => {
    const c = await connectClient();
    try {
      const errP = waitFor(c, 'room:error');
      c.emit('room:join', { roomId: 'XXXXX', nickname: 'Bob', playerId: uuid() });
      const err = await errP;
      assert.equal(err.code, 'ROOM_NOT_FOUND');
    } finally {
      c.disconnect();
    }
  });
});

// ================================================================
describe('room:join — 重連', () => {
  test('重連時 type=reconnect，is_online 更新為 true', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Alpha', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');

      c2.emit('room:join', { roomId, nickname: 'Beta', playerId: id2 });
      await waitFor(c2, 'room:join-ack');

      // c2 斷線後重連模擬：id2 再次 join
      const c3 = await connectClient();
      try {
        const ackP = waitFor(c3, 'room:join-ack');
        c3.emit('room:join', { roomId, nickname: 'Beta', playerId: id2 });
        const ack = await ackP;
        assert.equal(ack.type, 'reconnect');
        const me = ack.players.find(p => p.id === id2);
        assert.ok(me, '玩家仍在清單中');
        assert.equal(me.is_online, true);
      } finally {
        c3.disconnect();
      }
    } finally {
      c1.disconnect();
      c2.disconnect();
    }
  });
});

// ================================================================
describe('room:join — 觀戰', () => {
  test('canJoinAsPlayer=false → type=spectator', async () => {
    // 建立一個 canJoinAsPlayer 永遠回傳 false 的 namespace
    const specHttp = http.createServer();
    const specIo   = new Server(specHttp, { cors: { origin: '*' } });
    const specDb   = makeMockDb();

    registerRoomHandlers(specIo, specDb, {
      minPlayers:       2,
      canJoinAsPlayer:  () => false, // 永遠觀戰
      buildGameState:   () => null,
    });

    await new Promise(res => specHttp.listen(0, res));
    const specPort = specHttp.address().port;

    const mkClient = () => ioc(`http://localhost:${specPort}`, { transports: ['websocket'], reconnection: false, forceNew: true });

    const host  = mkClient();
    const later = mkClient();

    try {
      await connected(host);
      await connected(later);

      const roomId = uuid().slice(0, 6).toUpperCase();
      const hostId = uuid();

      host.emit('room:create', { roomId, nickname: 'Host', playerId: hostId, maxPlayers: 4, appId: 'test' });
      await waitFor(host, 'room:join-ack');

      // 新人加入 → 應成為觀戰者
      const specAckP = waitFor(later, 'room:join-ack');
      later.emit('room:join', { roomId, nickname: 'Viewer', playerId: uuid() });
      const ack = await specAckP;

      assert.equal(ack.type, 'spectator');
    } finally {
      host.disconnect();
      later.disconnect();
      specIo.close();
      specHttp.close();
    }
  });
});

// ================================================================
describe('room:ready', () => {
  test('切換 ready → room:players-updated 廣播', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'A', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');
      // 等待加入廣播的 players-updated 先到，避免和 ready 廣播混淆
      const joinUpdP = waitFor(c1, 'room:players-updated');
      c2.emit('room:join', { roomId, nickname: 'B', playerId: id2 });
      await Promise.all([waitFor(c2, 'room:join-ack'), joinUpdP]);

      const updP = waitFor(c1, 'room:players-updated');
      c2.emit('room:ready', { ready: true });
      const upd = await updP;
      const p2 = upd.players.find(p => p.id === id2);
      assert.equal(p2.is_ready, true);
    } finally {
      c1.disconnect();
      c2.disconnect();
    }
  });
});

// ================================================================
describe('room:kick', () => {
  test('房主踢人 → 被踢者收到 room:kicked，其他人收到 room:players-updated', async () => {
    const host  = await connectClient();
    const guest = await connectClient();
    const roomId  = uuid().slice(0, 6).toUpperCase();
    const hostId  = uuid();
    const guestId = uuid();

    try {
      host.emit('room:create', { roomId, nickname: 'Host', playerId: hostId, maxPlayers: 6, appId: 'test' });
      await waitFor(host, 'room:join-ack');

      // 先補充到 minPlayers(2) 以上再多加一個，讓踢人後 >= minPlayers
      const extra = await connectClient();
      const extraId = uuid();
      const extraUpdP = waitFor(host, 'room:players-updated');
      extra.emit('room:join', { roomId, nickname: 'Extra', playerId: extraId });
      await Promise.all([waitFor(extra, 'room:join-ack'), extraUpdP]);

      const guestUpdP = waitFor(host, 'room:players-updated');
      guest.emit('room:join', { roomId, nickname: 'Guest', playerId: guestId });
      await Promise.all([waitFor(guest, 'room:join-ack'), guestUpdP]);

      const kickedP = waitFor(guest, 'room:kicked');
      const updP    = waitFor(host,  'room:players-updated');
      host.emit('room:kick', { targetPlayerId: guestId });
      await Promise.all([kickedP, updP]);

      const players = roomCache.getPlayers(roomId);
      assert.ok(!players.find(p => p.id === guestId), '被踢者不在清單');
    } finally {
      host.disconnect();
      guest.disconnect();
    }
  });

  test('等待室踢人不受 minPlayers 限制', async () => {
    const host  = await connectClient();
    const guest = await connectClient();
    const roomId  = uuid().slice(0, 6).toUpperCase();
    const guestId = uuid();

    try {
      host.emit('room:create', { roomId, nickname: 'H', playerId: uuid(), maxPlayers: 4, appId: 'test' });
      await waitFor(host, 'room:join-ack');
      guest.emit('room:join', { roomId, nickname: 'G', playerId: guestId });
      await waitFor(guest, 'room:join-ack');
      // 只有 2 人，踢 1 人 → 剩 1 < minPlayers(2)，但還沒開始
      const kickedP = waitFor(guest, 'room:kicked');
      host.emit('room:kick', { targetPlayerId: guestId });
      await kickedP;
      assert.equal(roomCache.getPlayers(roomId).length, 1);
    } finally {
      host.disconnect();
      guest.disconnect();
    }
  });

  test('遊戲進行中踢人後低於 minPlayers → room:error (KICK_BELOW_MIN)', async () => {
    const host  = await connectClient();
    const guest = await connectClient();
    const roomId  = uuid().slice(0, 6).toUpperCase();
    const hostId  = uuid();
    const guestId = uuid();

    try {
      host.emit('room:create', { roomId, nickname: 'H', playerId: hostId, maxPlayers: 4, appId: 'test' });
      await waitFor(host, 'room:join-ack');
      guest.emit('room:join', { roomId, nickname: 'G', playerId: guestId });
      await waitFor(guest, 'room:join-ack');
      roomCache.updateRoom(roomId, { status: 'playing' });
      // 只有 2 人，踢 1 人 → 剩 1 < minPlayers(2)
      const errP = waitFor(host, 'room:error');
      host.emit('room:kick', { targetPlayerId: guestId });
      const err = await errP;
      assert.equal(err.code, 'KICK_BELOW_MIN');
    } finally {
      host.disconnect();
      guest.disconnect();
    }
  });

  test('非房主踢人 → room:error (FORBIDDEN)', async () => {
    const host  = await connectClient();
    const guest = await connectClient();
    const roomId  = uuid().slice(0, 6).toUpperCase();
    const hostId  = uuid();
    const guestId = uuid();

    try {
      host.emit('room:create', { roomId, nickname: 'H', playerId: hostId, maxPlayers: 4, appId: 'test' });
      await waitFor(host, 'room:join-ack');
      guest.emit('room:join', { roomId, nickname: 'G', playerId: guestId });
      await waitFor(guest, 'room:join-ack');

      const errP = waitFor(guest, 'room:error');
      guest.emit('room:kick', { targetPlayerId: hostId });
      const err = await errP;
      assert.equal(err.code, 'FORBIDDEN');
    } finally {
      host.disconnect();
      guest.disconnect();
    }
  });
});

// ================================================================
describe('room:transfer-host', () => {
  test('主動轉移房主 → 所有人收到 room:host-changed', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Host', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');
      c2.emit('room:join', { roomId, nickname: 'Guest', playerId: id2 });
      await waitFor(c2, 'room:join-ack');

      const hostChangedP = waitFor(c2, 'room:host-changed');
      c1.emit('room:transfer-host', { targetPlayerId: id2 });
      const evt = await hostChangedP;
      assert.equal(evt.newHostId, id2);

      const entry = roomCache.getEntry(roomId);
      assert.equal(entry.room.host_player_id, id2);
    } finally {
      c1.disconnect();
      c2.disconnect();
    }
  });
});

// ================================================================
describe('room:leave', () => {
  test('主動離開 → 其他人收到 room:players-updated（玩家移除）', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Stay', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');
      // 等待加入廣播的 players-updated 先到，避免和 leave 廣播混淆
      const joinUpdP2 = waitFor(c1, 'room:players-updated');
      c2.emit('room:join', { roomId, nickname: 'Leave', playerId: id2 });
      await Promise.all([waitFor(c2, 'room:join-ack'), joinUpdP2]);

      const updP = waitFor(c1, 'room:players-updated');
      c2.emit('room:leave');
      const upd = await updP;
      assert.ok(!upd.players.find(p => p.id === id2), '離開者不在清單');
    } finally {
      c1.disconnect();
      c2.disconnect();
    }
  });
});

// ================================================================
describe('退出 / 被踢 / 舊連線', () => {
  test('退出（等 ack）後立刻斷線 → 座位移除，不會被當成掉線（不廣播 player-offline）', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Stay', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');
      c2.emit('room:join', { roomId, nickname: 'Leaver', playerId: id2 });
      await waitFor(c2, 'room:join-ack');

      let sawOffline = false;
      c1.on('room:player-offline', () => { sawOffline = true; });
      const leftP = waitFor(c1, 'room:player-left');
      await c2.emitWithAck('room:leave'); // 與前端 leaveRoom() 相同：等 ack 再斷線
      c2.disconnect();
      await leftP;
      await new Promise(r => setTimeout(r, 300));
      assert.equal(sawOffline, false, '退出者不應被標示為離線');
    } finally {
      c1.disconnect();
      c2.disconnect();
    }
  });

  test('重連後舊連線晚到的 disconnect → 不會把玩家標成離線', async () => {
    const c1 = await connectClient();
    const oldSock = await connectClient();
    const newSock = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Host', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');
      oldSock.emit('room:join', { roomId, nickname: 'Dup', playerId: id2 });
      await waitFor(oldSock, 'room:join-ack');

      // 新連線接手（舊連線尚未被伺服器偵測斷線）
      newSock.emit('room:join', { roomId, nickname: 'Dup', playerId: id2 });
      const ack = await waitFor(newSock, 'room:join-ack');
      assert.equal(ack.type, 'reconnect');

      let sawOffline = false;
      c1.on('room:player-offline', () => { sawOffline = true; });
      oldSock.disconnect(); // 舊連線晚到的斷線
      await new Promise(r => setTimeout(r, 300));
      assert.equal(sawOffline, false, '已由新連線接手，不應標示離線');
    } finally {
      c1.disconnect();
      oldSock.disconnect();
      newSock.disconnect();
    }
  });

  test('被踢的人可用新暱稱重新加入', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const c3 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid(), id3 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Host', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');
      c2.emit('room:join', { roomId, nickname: 'OldName', playerId: id2 });
      await waitFor(c2, 'room:join-ack');
      c3.emit('room:join', { roomId, nickname: 'Third', playerId: id3 }); // 踢後仍需 ≥ minPlayers(2)
      await waitFor(c3, 'room:join-ack');

      const kickedP = waitFor(c2, 'room:kicked');
      c1.emit('room:kick', { targetPlayerId: id2 });
      await kickedP;

      c2.emit('room:join', { roomId, nickname: 'NewName', playerId: id2 });
      const ack = await waitFor(c2, 'room:join-ack');
      assert.equal(ack.type, 'player');
      assert.ok(ack.players.find(p => p.id === id2 && p.nickname === 'NewName'));
    } finally {
      c1.disconnect();
      c2.disconnect();
      c3.disconnect();
    }
  });
});

// ================================================================
describe('disconnect', () => {
  test('玩家斷線 → room:player-offline 廣播（玩家仍在名單）', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Online', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');
      c2.emit('room:join', { roomId, nickname: 'WillDrop', playerId: id2 });
      await waitFor(c2, 'room:join-ack');

      const offlineP = waitFor(c1, 'room:player-offline');
      c2.disconnect();
      const evt = await offlineP;
      assert.equal(evt.playerId, id2);

      // 玩家仍在 cache，但 is_online = false
      const p = roomCache.getPlayers(roomId).find(p => p.id === id2);
      assert.ok(p, '玩家應仍在清單');
      assert.equal(p.is_online, false);
    } finally {
      c1.disconnect();
    }
  });

  test('房主斷線 → 30 秒後自動轉移（啟動計時不等待）', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Host', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');
      c2.emit('room:join', { roomId, nickname: 'Guest', playerId: id2 });
      await waitFor(c2, 'room:join-ack');

      // 房主斷線（計時器啟動，30s 後轉移，但我們不等）
      c1.disconnect();
      // 等待 c2 收到 room:player-offline
      await waitFor(c2, 'room:player-offline');

      const entry = roomCache.getEntry(roomId);
      // 目前房主仍為 id1（計時未到），確認 cache 狀態正確
      assert.equal(entry.room.host_player_id, id1);
    } finally {
      c2.disconnect();
    }
  });
});

// ================================================================
describe('room:join-ack — gameState', () => {
  test('buildGameState hook 的回傳值出現在 room:join-ack.gameState', async () => {
    // 建立帶有 buildGameState hook 的 namespace
    const gsHttp = http.createServer();
    const gsIo   = new Server(gsHttp, { cors: { origin: '*' } });
    const gsDb   = makeMockDb();

    const gameState = { roundPhase: 'round1', timerRemaining: 50 };
    registerRoomHandlers(gsIo, gsDb, {
      minPlayers:      2,
      canJoinAsPlayer: () => true,
      buildGameState:  (_roomId) => gameState,
    });

    await new Promise(res => gsHttp.listen(0, res));
    const gsPort = gsHttp.address().port;

    const mkC = () => ioc(`http://localhost:${gsPort}`, { transports: ['websocket'], reconnection: false, forceNew: true });
    const c1 = mkC();
    const c2 = mkC();

    try {
      await connected(c1);
      await connected(c2);

      const roomId = uuid().slice(0, 6).toUpperCase();
      c1.emit('room:create', { roomId, nickname: 'H', playerId: uuid(), maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');

      const ackP = waitFor(c2, 'room:join-ack');
      c2.emit('room:join', { roomId, nickname: 'J', playerId: uuid() });
      const ack = await ackP;

      assert.deepEqual(ack.gameState, gameState);
    } finally {
      c1.disconnect();
      c2.disconnect();
      gsIo.close();
      gsHttp.close();
    }
  });
});

// ================================================================
describe('spectator upgrade (room:spectator-join)', () => {
  test('觀戰者申請升格 → 收到 room:join-ack(player)', async () => {
    const specHttp = http.createServer();
    const specIo   = new Server(specHttp, { cors: { origin: '*' } });
    const specDb   = makeMockDb();

    let canUpgrade = false;
    registerRoomHandlers(specIo, specDb, {
      minPlayers:          2,
      canJoinAsPlayer:     () => false,       // 新人一律觀戰
      spectatorCanUpgrade: () => canUpgrade,  // 由外部控制
      buildGameState:      () => null,
    });

    await new Promise(res => specHttp.listen(0, res));
    const sPort = specHttp.address().port;
    const mkC = () => ioc(`http://localhost:${sPort}`, { transports: ['websocket'], reconnection: false, forceNew: true });

    const host = mkC();
    const spec = mkC();

    try {
      await connected(host);
      await connected(spec);

      const roomId = uuid().slice(0, 6).toUpperCase();
      host.emit('room:create', { roomId, nickname: 'Host', playerId: uuid(), maxPlayers: 4, appId: 'test' });
      await waitFor(host, 'room:join-ack');

      spec.emit('room:join', { roomId, nickname: 'Viewer', playerId: uuid() });
      const specAck = await waitFor(spec, 'room:join-ack');
      assert.equal(specAck.type, 'spectator');

      // 開放升格
      canUpgrade = true;
      spec.emit('room:spectator-join');
      const upgradeAck = await waitFor(spec, 'room:join-ack');
      assert.equal(upgradeAck.type, 'player');
    } finally {
      host.disconnect();
      spec.disconnect();
      specIo.close();
      specHttp.close();
    }
  });
});

// ================================================================
describe('換房（同一條 socket 沒斷線就去別的房間）', () => {
  // 建立 A 房：host + guest，回傳兩條 socket 與 id
  async function setupRoomA() {
    const roomA = uuid().slice(0, 6).toUpperCase();
    const hostId = uuid(), guestId = uuid();
    const host = await connectClient();
    const guest = await connectClient();
    host.emit('room:create', { roomId: roomA, nickname: 'Host', playerId: hostId });
    await waitFor(host, 'room:join-ack');
    guest.emit('room:join', { roomId: roomA, nickname: 'Guest', playerId: guestId });
    await waitFor(guest, 'room:join-ack');
    return { roomA, host, hostId, guest, guestId };
  }

  for (const via of ['room:create', 'room:join']) {
    test(`房主從 A 直接 ${via} 到 B → 自 A 移除、房主轉移、不再收到 A 的廣播`, async () => {
      const { roomA, host, hostId, guest, guestId } = await setupRoomA();
      const roomB = uuid().slice(0, 6).toUpperCase();
      let other = null;
      try {
        if (via === 'room:join') {
          other = await connectClient();
          other.emit('room:create', { roomId: roomB, nickname: 'Other', playerId: uuid() });
          await waitFor(other, 'room:join-ack');
        }

        const hostChanged = waitFor(guest, 'room:host-changed');
        host.emit(via, { roomId: roomB, nickname: 'Host', playerId: hostId });
        const ack = await waitFor(host, 'room:join-ack');
        assert.equal(ack.room.id, roomB);

        assert.equal((await hostChanged).newHostId, guestId);
        const a = roomCache.getEntry(roomA);
        assert.ok(!a.players.some(p => p.id === hostId), 'A 的 cache 不應再有 host');
        assert.equal(db._players[hostId].room_id, roomB, 'DB 的 player 列應屬於 B');

        // 之後 A 有人加入，已經在 B 的 host 不應收到 A 的廣播
        let leaked = false;
        host.on('room:players-updated', ({ players }) => {
          if (players.some(p => p.id === guestId)) leaked = true;
        });
        const late = await connectClient();
        late.emit('room:join', { roomId: roomA, nickname: 'Late', playerId: uuid() });
        await waitFor(late, 'room:join-ack');
        await new Promise(r => setTimeout(r, 100));
        late.disconnect();
        assert.equal(leaked, false, 'host 仍收到 A 房的廣播');
      } finally {
        host.disconnect(); guest.disconnect(); other?.disconnect();
      }
    });
  }

  test('別人用已存在的房號建房 → room:error (ROOM_EXISTS)，不會卡住', async () => {
    const roomId = uuid().slice(0, 6).toUpperCase();
    const c1 = await connectClient();
    const c2 = await connectClient();
    try {
      c1.emit('room:create', { roomId, nickname: 'A', playerId: uuid() });
      await waitFor(c1, 'room:join-ack');
      c2.emit('room:create', { roomId, nickname: 'B', playerId: uuid() });
      const err = await waitFor(c2, 'room:error');
      assert.equal(err.code, 'ROOM_EXISTS');
    } finally {
      c1.disconnect(); c2.disconnect();
    }
  });

  test('房主重試建房（房間列已存在、player 未寫入）→ 降級為加入', async () => {
    const roomId = uuid().slice(0, 6).toUpperCase();
    const hostId = uuid();
    seedRoom(roomId, hostId);
    const c = await connectClient();
    try {
      c.emit('room:create', { roomId, nickname: 'Host', playerId: hostId });
      const ack = await waitFor(c, 'room:join-ack');
      assert.equal(ack.room.id, roomId);
      assert.equal(ack.room.host_player_id, hostId);
      assert.ok(ack.players.some(p => p.id === hostId));
    } finally {
      c.disconnect();
    }
  });
});

// ================================================================
describe('連線狀態恢復（connectionStateRecovery）', () => {
  // 模擬網路中斷（非主動斷線）：關掉底層連線，且先不讓它自動重連，方便在斷線期間製造廣播
  async function dropConnection(c) {
    c.io.reconnection(false);
    const p = waitFor(c, 'disconnect');
    c.io.engine.close();
    await p;
  }

  test('短暫斷線後恢復 → 不必 room:join：收到 join-ack(reconnect)、補送漏掉的廣播、重新標成在線', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Host', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');
      c2.emit('room:join', { roomId, nickname: 'Flaky', playerId: id2 });
      await waitFor(c2, 'room:join-ack');

      const offlineP = waitFor(c1, 'room:player-offline');
      await dropConnection(c2);
      await offlineP;

      // 斷線期間的廣播：c2 收不到，恢復時應補送
      const readyP = waitFor(c1, 'room:players-updated');
      c1.emit('room:ready', { ready: true });
      await readyP;

      const updates = [];
      c2.on('room:players-updated', d => updates.push(d));
      const ackP   = waitFor(c2, 'room:join-ack');
      const reconP = waitFor(c1, 'room:player-reconnected');
      c2.connect();
      await connected(c2);
      assert.equal(c2.recovered, true, '應走連線恢復');

      const ack = await ackP;
      assert.equal(ack.type, 'reconnect');
      assert.equal((await reconP).playerId, id2);
      assert.ok(updates.some(d => d.players.find(p => p.id === id1)?.is_ready === true), '應補送斷線期間的 ready 廣播');
      assert.equal(roomCache.getPlayers(roomId).find(p => p.id === id2).is_online, true);
    } finally {
      c1.disconnect();
      c2.disconnect();
    }
  });

  test('斷線期間被踢出 → 恢復時收到 room:kicked，不會被拉回房間', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const c3 = await connectClient();
    const roomId = uuid().slice(0, 6).toUpperCase();
    const id1 = uuid(), id2 = uuid(), id3 = uuid();

    try {
      c1.emit('room:create', { roomId, nickname: 'Host', playerId: id1, maxPlayers: 4, appId: 'test' });
      await waitFor(c1, 'room:join-ack');
      c2.emit('room:join', { roomId, nickname: 'Gone', playerId: id2 });
      await waitFor(c2, 'room:join-ack');
      c3.emit('room:join', { roomId, nickname: 'Stay', playerId: id3 });
      await waitFor(c3, 'room:join-ack');

      const offlineP = waitFor(c1, 'room:player-offline');
      await dropConnection(c2);
      await offlineP;

      const leftP = waitFor(c1, 'room:player-left');
      c1.emit('room:kick', { targetPlayerId: id2 });
      await leftP;

      const kickedP = waitFor(c2, 'room:kicked');
      c2.connect();
      await connected(c2);
      assert.equal(c2.recovered, true);
      await kickedP;
      assert.ok(!roomCache.getPlayers(roomId).some(p => p.id === id2), '不應被加回名單');
    } finally {
      c1.disconnect();
      c2.disconnect();
      c3.disconnect();
    }
  });
});
