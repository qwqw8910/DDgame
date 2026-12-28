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
const { makeMockDb } = require('../helpers/mockDb');
process.env.SM_BOT_DELAY = '0.05'; // 電腦玩家動作加速
const { registerNamespace } = require('../../script-murder/index');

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
  const act = me.view.actIndex; // 序幕說完會直接進下一幕的劇情，不要接著過
  for (let i = 0; i < 40 && me.view.phase === 'act' && me.view.step === 'brief' && me.view.actIndex === act; i++) {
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

  // 讀手冊時就看得到序幕旁白
  assert.match(host.view.narration[0], /2028/);
  // 全員準備 → 自我介紹
  const readyAll = () => ps.forEach(p => emit(roomId, p, 'sm:ready', { ready: true }));
  readyAll();
  await until(() => host.view.phase === 'act' && host.view.actIndex === 0, 'prologue');
  // 序幕：先公布誠信條款（觀戰者也看得到），再輪流自我介紹，偵探先
  assert.deepEqual(host.view.brief.items.map(it => it.kind), ['clue', ...Array(5).fill('speak')]);
  assert.equal(host.view.brief.items[1].roleId, 'DET');
  for (const p of [...ps, f]) assert.ok(p.view.clues.find(c => c.id === 'P0')?.public, p.name);
  await passBrief(roomId, ps, 'prologue brief');
  assert.deepEqual([host.view.actIndex, host.view.step], [1, 'brief'], '序幕沒有討論，直接進第一幕');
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

  // 偵探第三幕才拿到私密線索
  assert.equal(byRole.DET.view.clues.find(c => c.id === 'D2'), undefined);
  while (host.view.actIndex < 3) {
    const before = `${host.view.actIndex}-${host.view.step}`;
    emit(roomId, host, 'sm:next');
    await until(() => `${host.view.actIndex}-${host.view.step}` !== before, 'advance to act 3');
  }
  await until(() => [byRole.DET, byRole.A].every(p => p.view.actIndex === 3), 'act 3 views');
  assert.ok(byRole.DET.view.clues.find(c => c.id === 'D2')?.text);
  assert.equal(byRole.A.view.clues.find(c => c.id === 'D2'), undefined);

  // 一路推到最終投票
  for (let i = 0; i < 20 && host.view.phase !== 'vote'; i++) {
    const before = `${host.view.actIndex}-${host.view.step}`;
    emit(roomId, host, 'sm:next');
    await until(() => host.view.phase === 'vote' || `${host.view.actIndex}-${host.view.step}` !== before, 'advance');
  }
  assert.equal(host.view.phase, 'vote');

  // 投 B（兇手）：偵探 2 票 + C + D
  emit(roomId, byRole.DET, 'sm:vote', { roleId: 'B' });
  emit(roomId, byRole.A, 'sm:vote', { roleId: 'C' });
  emit(roomId, byRole.B, 'sm:vote', { roleId: 'D' });
  emit(roomId, byRole.C, 'sm:vote', { roleId: 'B' });
  emit(roomId, byRole.D, 'sm:vote', { roleId: 'B' });
  await until(() => host.view.phase === 'reveal', 'reveal');
  assert.equal(host.view.reveal.winner, 'good');
  assert.equal(host.view.reveal.factions.B, 'killer');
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
  assert.deepEqual([solo.view.actIndex, solo.view.step], [1, 'brief']);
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

test('房主當主持人：不佔座位、看得到全部、控制流程；5 位玩家照常玩完一局', async () => {
  const roomId = 'SM0004';
  const ps = await makeRoom(roomId, ['gm', 'q1', 'q2', 'q3', 'q4']);
  const [gm] = ps;

  // 非房主不能設定；開啟後 4 位玩家還差 1 位，第 6 人進來是玩家不是觀戰
  emit(roomId, ps[1], 'sm:host-gm', { on: true });
  await until(() => ps[1].errors.some(e => e.code === 'FORBIDDEN'), 'non-host rejected');
  emit(roomId, gm, 'sm:host-gm', { on: true });
  await until(() => ps.every(p => p.view.gmId === gm.id), 'gm on');
  emit(roomId, gm, 'sm:start');
  await until(() => gm.errors.some(e => e.code === 'PLAYER_COUNT'), '主持人不算人數');
  const last = await connect('q5');
  last.socket.emit('room:join', { roomId, nickname: 'q5', playerId: last.id });
  await until(() => last.ack, 'q5 ack');
  assert.equal(last.ack.type, 'player');
  ps.push(last);
  const late = await connect('q6');
  late.socket.emit('room:join', { roomId, nickname: 'q6', playerId: late.id });
  await until(() => late.ack, 'q6 ack');
  assert.equal(late.ack.type, 'spectator', '5 位玩家滿了');

  emit(roomId, gm, 'sm:start');
  await until(() => ps.every(p => p.view?.phase === 'reading'), 'reading');
  const players = ps.slice(1);
  assert.equal(gm.view.me, null);
  assert.equal(gm.view.seats.length, 5);
  assert.equal(gm.view.gm.roles.find(r => r.faction === 'killer').roleId, 'B');
  late.socket.emit('sm:sync', { roomId });
  await until(() => late.view?.phase === 'reading', 'spectator view');
  for (const p of [...players, late]) assert.ok(!('gm' in p.view) && !JSON.stringify(p.view).includes('killer'));

  // 玩家全員準備就推進，不等主持人
  players.forEach(p => emit(roomId, p, 'sm:ready', { ready: true }));
  await until(() => gm.view.phase === 'act', 'advance without gm ready');

  // 主持人控制流程；自己不能搜證、投票
  for (let i = 0; i < 30 && !(gm.view.actIndex === 1 && gm.view.step === 'poll'); i++) {
    const before = `${gm.view.actIndex}-${gm.view.step}`;
    if (gm.view.step === 'search') {
      emit(roomId, gm, 'sm:search', { clueId: 'L1' });
      await until(() => gm.errors.some(e => e.code === 'NOT_PLAYER'), 'gm cannot search');
    }
    emit(roomId, gm, 'sm:next');
    await until(() => `${gm.view.actIndex}-${gm.view.step}` !== before, 'gm next');
  }
  players.forEach(p => emit(roomId, p, 'sm:poll', { roleId: 'D' }));
  await until(() => gm.view.actIndex === 2, 'poll done without gm');
  assert.deepEqual(gm.view.pollHistory[0].counts, { D: 5 });

  // 主持人重新連線仍是主持人
  gm.socket.close();
  await until(() => players[0].view.hostId === gm.id, 'still host');
  const back = await connect('gm');
  back.socket.emit('room:join', { roomId, nickname: 'gm', playerId: gm.id });
  await until(() => back.view?.gm, 'gm view after reconnect');
  assert.equal(back.ack.type, 'reconnect');

  while (back.view.phase !== 'vote') {
    const before = `${back.view.actIndex}-${back.view.step}`;
    emit(roomId, back, 'sm:next');
    await until(() => back.view.phase === 'vote' || `${back.view.actIndex}-${back.view.step}` !== before, 'advance');
  }
  players.forEach(p => emit(roomId, p, 'sm:vote', { roleId: p.view.me.roleId === 'A' ? 'B' : 'A' }));
  await until(() => back.view.phase === 'reveal', 'reveal');
  assert.equal(Object.keys(back.view.reveal.votes).length, 5);

  // 回大廳：設定保留
  emit(roomId, back, 'sm:restart');
  await until(() => back.view.phase === 'lobby', 'lobby');
  assert.equal(back.view.gmId, gm.id);
});

test('主持人換房主：大廳時設定取消；遊戲中控制權交給新房主，角色不變', async () => {
  const roomId = 'SM0005';
  const ps = await makeRoom(roomId, ['r0', 'r1', 'r2']);
  const [a, b] = ps;
  emit(roomId, a, 'sm:host-gm', { on: true });
  await until(() => b.view.gmId === a.id, 'gm on');
  a.socket.emit('room:transfer-host', { targetPlayerId: b.id });
  await until(() => b.view.hostId === b.id && b.view.gmId === null, 'gm cleared');

  emit(roomId, b, 'sm:host-gm', { on: true });
  emit(roomId, b, 'sm:bots', { count: 'fill' });
  await until(() => a.view.lobbyBots.length === 3, '2 位玩家＋3 位電腦');
  // 關掉主持人：房主要座位，多出來的電腦拿掉
  emit(roomId, b, 'sm:host-gm', { on: false });
  await until(() => a.view.lobbyBots.length === 2, 'bot trimmed');
  emit(roomId, b, 'sm:host-gm', { on: true });
  emit(roomId, b, 'sm:bots', { count: 'fill' });
  emit(roomId, b, 'sm:start');
  await until(() => b.view.gm, 'started');

  // 主持人離開：房主轉給玩家，新房主沒有主持人視角，但能推進
  await new Promise(r => b.socket.emit('room:leave', r));
  await until(() => a.view.hostId === a.id || ps[2].view.hostId === ps[2].id, 'host moved');
  const host = [a, ps[2]].find(p => p.view.hostId === p.id);
  assert.ok(!('gm' in host.view) && host.view.me);
  emit(roomId, host, 'sm:next');
  await until(() => host.view.phase === 'act', 'new host can advance');
  emit(roomId, host, 'sm:restart');
  await until(() => host.view.phase === 'lobby', 'lobby');
  assert.equal(host.view.gmId, null);
});
