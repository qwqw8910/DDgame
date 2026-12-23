// ================================================================
//  劇本殺 — 整合測試（真 socket.io + 記憶體 Mock DB）
//  執行：node --test --test-force-exit tests/integration/script-murder.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Server } = require('socket.io');
const { io: ioc } = require('socket.io-client');
process.env.SM_BOT_DELAY = '0.05'; // 電腦玩家動作加速
const { registerNamespace } = require('../../script-murder/index');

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
  const socket = ioc(`http://localhost:${port}/script-murder`, {
    transports: ['websocket'], reconnection: false, forceNew: true,
  });
  clients.push(socket);
  const p = { name, id: `id-${name}`, socket, view: null, ack: null, errors: [], notices: [] };
  socket.on('sm:state', v => { p.view = v; });
  socket.on('sm:error', e => p.errors.push(e));
  socket.on('sm:notice', n => p.notices.push(n.message));
  socket.on('room:join-ack', a => { p.ack = a; });
  await new Promise(r => socket.on('connect', r));
  return p;
}

// 劇情與必說：一項一項過。發言由輪到的真人按「我說完了」；劇情、道具、電腦與離線者由房主（players[0]）按下一個
async function passBrief(roomId, players, label = 'brief') {
  const me = players[0];
  const at = () => `${me.view.actIndex}|${me.view.step}|${me.view.brief?.idx ?? ''}`;
  for (let i = 0; i < 40 && me.view.phase === 'act' && me.view.step === 'brief'; i++) {
    const it = me.view.brief.items[me.view.brief.idx];
    const before = at();
    const speaker = it.kind === 'speak' && players.find(p => p.id === it.playerId);
    if (speaker) emit(roomId, speaker, 'sm:ready', { ready: true });
    else emit(roomId, me, 'sm:brief-next');
    await until(() => at() !== before, `${label} #${i}`);
  }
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
  const ps = [];
  for (const n of names) ps.push(await connect(n));
  const [host, ...rest] = ps;
  host.socket.emit('room:create', { roomId, nickname: host.name, playerId: host.id, maxPlayers: 8, appId: 'script-murder' });
  await until(() => host.ack, 'host ack');
  for (const p of rest) {
    p.socket.emit('room:join', { roomId, nickname: p.name, playerId: p.id });
    await until(() => p.ack, `${p.name} ack`);
  }
  await until(() => ps.every(p => p.view?.phase === 'lobby'), 'lobby views');
  return ps;
}

const emit = (roomId, p, ev, data = {}) => p.socket.emit(ev, { roomId, ...data });

test('完整一局：選劇本 → 人數檢查 → 閱讀 → 四幕（搜證／投票）→ 最終指認 → 真相', async () => {
  const roomId = 'SM0001';
  const ps = await makeRoom(roomId, ['a', 'b', 'c', 'd']);
  const [host] = ps;

  assert.equal(host.view.catalog[0].players, 5);
  emit(roomId, ps[1], 'sm:select-script', { scriptId: 'office-murder' });
  await until(() => ps[1].errors.some(e => e.code === 'FORBIDDEN'), 'non-host select rejected');

  emit(roomId, host, 'sm:start');
  await until(() => host.errors.some(e => e.code === 'PLAYER_COUNT'), '4 人不能開 5 人本');

  const e = await connect('e');
  e.socket.emit('room:join', { roomId, nickname: 'e', playerId: e.id });
  await until(() => e.ack, 'e ack');
  ps.push(e);

  // 第 6 人進來成為觀戰者
  const f = await connect('f');
  f.socket.emit('room:join', { roomId, nickname: 'f', playerId: f.id });
  await until(() => f.ack, 'f ack');
  assert.equal(f.ack.type, 'spectator');

  emit(roomId, host, 'sm:start');
  await until(() => ps.every(p => p.view?.phase === 'reading'), 'reading');

  // 每人只拿到自己的手冊；連兇手自己都不知道（hiddenKiller）
  const roles = ps.map(p => p.view.me.roleId);
  assert.deepEqual(new Set(roles), new Set(['A', 'B', 'C', 'D', 'DET']));
  assert.ok(ps.every(p => !JSON.stringify(p.view).includes('killer')));
  const byRole = Object.fromEntries(ps.map(p => [p.view.me.roleId, p]));
  assert.equal(byRole.A.view.me.faction, 'suspect');

  // 觀戰者索取視圖：沒有 me
  f.socket.emit('sm:sync', { roomId });
  await until(() => f.view?.phase === 'reading', 'spectator view');
  assert.equal(f.view.me, null);

  // 全員準備 → 序幕
  const readyAll = () => ps.forEach(p => emit(roomId, p, 'sm:ready', { ready: true }));
  readyAll();
  await until(() => host.view.phase === 'act' && host.view.actIndex === 0, 'prologue');
  assert.match(host.view.narration[0], /2028/);
  // 序幕：旁白後依角色順序輪流自我介紹，不是發言者按準備會被擋
  assert.equal(host.view.brief.items[0].kind, 'narration');
  await passBrief(roomId, ps, 'prologue brief');
  assert.equal(host.view.step, 'discuss');
  readyAll();
  await until(() => host.view.actIndex === 1 && host.view.step === 'brief', 'act 1 brief');
  // 第一幕：道具在旁白之後才一張一張公布，搜證卡要到搜證才列出
  assert.equal(host.view.clues.find(c => c.id === 'P1'), undefined);
  assert.equal(host.view.clues.filter(c => c.available).length, 0);
  assert.equal(host.view.endsAt, null, '劇情與必說不倒數');
  emit(roomId, host, 'sm:brief-next');
  await until(() => host.view.brief.idx === 1, 'first prop');
  assert.ok(host.view.clues.find(c => c.id === 'P1')?.public);
  await passBrief(roomId, ps, 'act 1 brief');
  assert.equal(host.view.step, 'search');

  // 搜證：A 拿 L1；B 試著拿同一張被拒；沒有公開線索的指令
  emit(roomId, byRole.A, 'sm:search', { clueId: 'L1' });
  await until(() => byRole.A.view.clues.find(c => c.id === 'L1')?.text, 'A got L1');
  assert.equal(byRole.B.view.clues.find(c => c.id === 'L1').taken, true);
  emit(roomId, byRole.B, 'sm:search', { clueId: 'L1' });
  await until(() => byRole.B.errors.some(x => x.code === 'TAKEN'), 'taken');
  assert.equal(byRole.B.view.clues.find(c => c.id === 'L1').text, undefined);

  // 房主延長、再強制下一步
  const endsAt = host.view.endsAt;
  emit(roomId, host, 'sm:extend');
  await until(() => host.view.endsAt > endsAt, 'extended');
  emit(roomId, host, 'sm:next');
  await until(() => host.view.step === 'discuss', 'act 1 discuss');
  readyAll();
  await until(() => host.view.step === 'poll', 'act 1 poll');

  // 階段投票：全員投完自動進下一幕，只公布票數
  ps.forEach(p => emit(roomId, p, 'sm:poll', { roleId: 'D' }));
  await until(() => host.view.actIndex === 2, 'act 2');
  assert.deepEqual(host.view.pollHistory[0].counts, { D: 5 });

  // 偵探第二幕拿到私密線索
  assert.ok(byRole.DET.view.clues.find(c => c.id === 'D2')?.text);
  assert.equal(byRole.A.view.clues.find(c => c.id === 'D2'), undefined);

  // 一路推到最終投票
  for (let i = 0; i < 20 && host.view.phase !== 'vote'; i++) {
    const before = `${host.view.actIndex}-${host.view.step}`;
    emit(roomId, host, 'sm:next');
    await until(() => host.view.phase === 'vote' || `${host.view.actIndex}-${host.view.step}` !== before, 'advance');
  }
  assert.equal(host.view.phase, 'vote');

  // 投 A（兇手）：偵探 2 票 + C + D
  emit(roomId, byRole.DET, 'sm:vote', { roleId: 'A' });
  emit(roomId, byRole.A, 'sm:vote', { roleId: 'C' });
  emit(roomId, byRole.B, 'sm:vote', { roleId: 'D' });
  emit(roomId, byRole.C, 'sm:vote', { roleId: 'A' });
  emit(roomId, byRole.D, 'sm:vote', { roleId: 'A' });
  await until(() => host.view.phase === 'reveal', 'reveal');
  assert.equal(host.view.reveal.winner, 'good');
  assert.equal(host.view.reveal.factions.A, 'killer');
  assert.equal(f.view.phase, 'reveal');

  // 回大廳
  emit(roomId, host, 'sm:restart');
  await until(() => ps.every(p => p.view.phase === 'lobby'), 'back to lobby');
});

test('有人斷線：在線的人全員準備仍會推進，斷線者的必說不公開', async () => {
  const roomId = 'SM0002';
  const ps = await makeRoom(roomId, ['h', 'i', 'j', 'k', 'l']);
  const [host] = ps;
  emit(roomId, host, 'sm:start');
  await until(() => ps.every(p => p.view?.phase === 'reading'), 'reading');

  const gone = ps[4];
  const goneRole = gone.view.me.roleId;
  gone.socket.close();
  const left = ps.slice(0, 4);
  await until(() => host.view.seats.find(s => s.playerId === gone.id)?.online === false, 'offline seen');

  const readyAll = () => left.forEach(p => emit(roomId, p, 'sm:ready', { ready: true }));
  readyAll();
  await until(() => host.view.phase === 'act', 'act 0 without offline player');
  emit(roomId, host, 'sm:next');
  emit(roomId, host, 'sm:next');
  await until(() => host.view.actIndex === 1, 'act 1');
  // 輪到斷線者時房主可換下一位；必說不會由系統公開
  await passBrief(roomId, left, 'act 1 brief with offline speaker');
  assert.equal(host.view.step, 'search');
  assert.ok(host.view.seats.some(s => s.roleId === goneRole && !s.online));
  assert.equal(host.view.offlineMustSay, undefined);
});

test('單人測試：大廳加電腦補滿，電腦會搜證（不公開）、階段投票、最終投票', async () => {
  const roomId = 'SM0003';
  const [solo] = await makeRoom(roomId, ['solo']);
  assert.equal(solo.view.devBots, true);

  emit(roomId, solo, 'sm:start');
  await until(() => solo.errors.some(e => e.code === 'PLAYER_COUNT'), '沒開補電腦不能開局');

  // 先加 2 位，再補滿；電腦在大廳就看得到
  emit(roomId, solo, 'sm:bots', { count: 2 });
  await until(() => solo.view.lobbyBots.length === 2, 'two bots');
  emit(roomId, solo, 'sm:bots', { count: 'fill' });
  await until(() => solo.view.lobbyBots.length === 4, 'filled bots');
  assert.deepEqual(solo.view.lobbyBots.map(b => b.name), ['電腦 1', '電腦 2', '電腦 3', '電腦 4']);

  // 座位滿了：再有人加入就變觀戰者
  const late = await connect('late');
  late.socket.emit('room:join', { roomId, nickname: 'late', playerId: late.id });
  await until(() => late.ack, 'late ack');
  assert.equal(late.ack.type, 'spectator');
  emit(roomId, solo, 'sm:start');
  await until(() => solo.view.phase === 'reading', 'reading');
  assert.equal(solo.view.seats.filter(x => x.bot).length, 4);
  assert.ok(solo.view.names[solo.view.seats.find(x => x.bot).playerId].startsWith('電腦'));

  // 只有真人要準備
  const ready = () => emit(roomId, solo, 'sm:ready', { ready: true });
  ready();
  await until(() => solo.view.phase === 'act', 'prologue');
  await passBrief(roomId, [solo], 'solo prologue');
  assert.equal(solo.view.step, 'discuss');
  ready(); await until(() => solo.view.actIndex === 1, 'act 1');
  // 電腦的必說不會由系統公開
  await passBrief(roomId, [solo], 'solo act 1 brief');
  assert.equal(solo.view.step, 'search');
  assert.equal(solo.view.offlineMustSay, undefined);

  // 電腦會翻卡，但內容不會公開
  await until(() => solo.view.clues.some(c => c.taken && c.owner?.startsWith('bot-')), 'bot took a clue');
  assert.ok(solo.view.clues.filter(c => c.owner?.startsWith('bot-')).every(c => !c.text));

  ready(); await until(() => solo.view.step === 'discuss', 'discuss');
  ready(); await until(() => solo.view.step === 'poll', 'poll');
  emit(roomId, solo, 'sm:poll', { roleId: 'A' });
  await until(() => solo.view.actIndex === 2, 'poll done after bots voted');
  assert.equal(solo.view.pollHistory[0].voters, 5);

  for (let i = 0; i < 20 && solo.view.phase !== 'vote'; i++) {
    const before = `${solo.view.actIndex}-${solo.view.step}`;
    emit(roomId, solo, 'sm:next');
    await until(() => solo.view.phase === 'vote' || `${solo.view.actIndex}-${solo.view.step}` !== before, 'advance');
  }
  const target = solo.view.me.roleId === 'C' ? 'A' : 'C';
  emit(roomId, solo, 'sm:vote', { roleId: target });
  await until(() => solo.view.phase === 'reveal', 'reveal after bots voted');
  assert.equal(Object.keys(solo.view.reveal.votes).length, 5);
});
