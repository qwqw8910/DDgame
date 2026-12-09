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

let httpServer, io, port, db, kit;
const clients = [];

before(async () => {
  httpServer = http.createServer();
  io = new Server(httpServer, { cors: { origin: '*' } });
  db = makeMockDb();
  kit = registerNamespace(io, db);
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
  const p = { name, id: `id-${name}`, socket, view: null, ack: null, errors: [], leaked: [], ix: [] };
  socket.on('ww:ix', e => p.ix.push(e));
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

test('角色外觀 look：撞色換色、觀戰者不能送、重連保留、回大廳保留', async () => {
  const roomId = 'WW0003';
  const [a, b] = await Promise.all(['la', 'lb'].map(connect));
  a.socket.emit('room:create', { roomId, nickname: 'la', playerId: a.id, maxPlayers: 6, appId: 'werewolf' });
  await until(() => a.ack, 'host ack');
  b.socket.emit('room:join', { roomId, nickname: 'lb', playerId: b.id });
  await until(() => b.ack && b.view?.phase === 'lobby', 'b lobby');

  a.socket.emit('ww:look', { roomId, animal: 'fox', color: 'amber' });
  await until(() => b.view.looks?.[a.id], 'a look seen by b');
  assert.deepEqual(b.view.looks[a.id], { animal: 'fox', color: 'amber' });

  b.socket.emit('ww:look', { roomId, animal: 'fox', color: 'amber' });
  await until(() => a.view.looks?.[b.id], 'b look seen by a');
  assert.equal(a.view.looks[b.id].animal, 'fox');
  assert.notEqual(a.view.looks[b.id].color, 'amber', '後到的人換色');
  assert.deepEqual(a.view.looks[a.id], { animal: 'fox', color: 'amber' }, '先到的不變');

  // 非白名單 → 錯誤，狀態不變
  const before = JSON.stringify(a.view.looks);
  b.socket.emit('ww:look', { roomId, animal: 'dragon', color: 'amber' });
  await until(() => b.errors.some(e => e.code === 'BAD_LOOK'), 'bad look');
  assert.equal(JSON.stringify(a.view.looks), before);

  // 重連（同 playerId）保留
  b.socket.close();
  const b2 = await connect('lb');
  b2.socket.emit('room:join', { roomId, nickname: 'lb', playerId: b.id });
  await until(() => b2.ack && b2.view?.looks?.[b.id], 'b2 view');
  assert.deepEqual(b2.view.looks[b.id], a.view.looks[b.id]);

  // 開局（機器人補滿）→ 座位帶入外觀；回大廳後仍保留
  a.socket.emit('ww:bots', { roomId, size: 6 });
  await until(() => a.view.bots.length === 4, 'bots');
  await until(() => Object.keys(a.view.looks).length === 6, 'bot looks');
  a.socket.emit('ww:start', { roomId });
  await until(() => a.view.phase === 'dealing', 'dealing');
  const mine = a.view.seats.find(s => s.id === a.id);
  assert.deepEqual(mine.look, { animal: 'fox', color: 'amber' });
  assert.ok(a.view.seats.every(s => s.look), '每個座位都有外觀');
  const seatKeys = a.view.seats.map(s => `${s.look.animal}|${s.look.color}`);
  assert.equal(new Set(seatKeys).size, 6);

  // 遊戲中送 look 會被擋
  a.socket.emit('ww:look', { roomId, animal: 'cat', color: 'ash' });
  await until(() => a.errors.some(e => e.code === 'BAD_PHASE'), 'phase error');
});

test('角色外觀 look：觀戰者送出會被忽略', async () => {
  const roomId = 'WW0004';
  const a = await connect('sa');
  a.socket.emit('room:create', { roomId, nickname: 'sa', playerId: a.id, maxPlayers: 6, appId: 'werewolf' });
  await until(() => a.ack, 'host ack');
  a.socket.emit('ww:bots', { roomId, size: 6 });
  await until(() => a.view.bots.length === 5, 'bots');
  a.socket.emit('ww:start', { roomId });
  await until(() => a.view.phase === 'dealing', 'dealing');

  const s = await connect('spec');
  s.socket.emit('room:join', { roomId, nickname: 'spec', playerId: s.id });
  await until(() => s.ack, 'spectator ack');
  const n = Object.keys(a.view.looks).length;
  s.socket.emit('ww:look', { roomId, animal: 'cat', color: 'ash' });
  await new Promise(r => setTimeout(r, 200));
  assert.equal(s.errors.length, 0);
  assert.equal(Object.keys(a.view.looks).length, n);
  assert.ok(!a.view.looks[s.id]);
});

// ════════════════════════════════════════════════════════════════
//  3D 營火互動（第三、四階段）：收件人過濾、防洩密、冷卻
//  6 個真人（h1,h2 狼、h3 預言家、h4 女巫、h5,h6 平民），直接操作伺服器上的 game 來控制階段
// ════════════════════════════════════════════════════════════════
const wait = ms => new Promise(r => setTimeout(r, ms));
const zero = () => 0;

async function interactionRoom(roomId) {
  const names = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
  const ps = await Promise.all(names.map(n => connect(`${roomId}${n}`)));
  const byName = {};
  ps.forEach((p, i) => { byName[names[i]] = p; });
  ps[0].socket.emit('room:create', { roomId, nickname: 'h1', playerId: ps[0].id, maxPlayers: 6, appId: 'werewolf' });
  await until(() => ps[0].ack, 'host ack');
  for (let i = 1; i < 6; i++) {
    ps[i].socket.emit('room:join', { roomId, nickname: names[i], playerId: ps[i].id });
    await until(() => ps[i].ack, `ack ${names[i]}`);
  }
  await until(() => ps.every(p => p.view?.phase === 'lobby'), 'lobby');
  ps[0].socket.emit('ww:start', { roomId });
  await until(() => ps.every(p => p.view?.phase === 'dealing'), 'dealing');
  const game = kit.getGame(roomId);
  const roles = { [ps[0].id]: 'wolf', [ps[1].id]: 'wolf', [ps[2].id]: 'seer', [ps[3].id]: 'witch', [ps[4].id]: 'villager', [ps[5].id]: 'villager' };
  for (const s of game.seats) s.role = roles[s.id];
  return { ps, byName, game, roomId, id: n => byName[n].id };
}
const ixOf = p => p.ix.filter(e => e.kind !== 'head');
const noIx = (ps, label) => ps.forEach(p => assert.deepEqual(p.ix, [], `${label}：${p.name} 不該收到任何互動`));
const toDay = (game) => { game.phase = 'speak'; game.speak = { kind: 'speak', order: game.seats.map(s => s.id), idx: 0 }; game.endsAt = Date.now() + 1e7; };
const toNightStep = (game, step) => {
  L.advance(game, zero); // dealing → night
  game.night.startsAt = Date.now() - 1;
  while (L.currentStep(game).step !== step) L.advance(game, zero);
  game.endsAt = Date.now() + 1e7;
};

test('互動 1：夜晚非狼的活人收不到任何狼的事件，狼同伴收得到；非行動者送的被丟棄', async () => {
  L.config.timeScale = 1;
  try {
    const r = await interactionRoom('WW0101');
    const { ps, game, roomId, byName } = r;
    toNightStep(game, 'wolves'); kit.pushState(roomId);
    await wait(60);

    byName.h1.socket.emit('ww:emote', { roomId, name: 'nod' });
    await until(() => byName.h2.ix.length === 1, 'wolf mate gets it');
    assert.equal(byName.h2.ix[0].from, r.id('h1'));
    assert.equal(byName.h2.ix[0].name, 'nod');
    byName.h1.socket.emit('ww:head', { roomId, target: r.id('h2') });
    await until(() => byName.h2.ix.some(e => e.kind === 'head'), 'head to wolf mate');
    await wait(150);
    for (const n of ['h3', 'h4', 'h5', 'h6']) assert.deepEqual(byName[n].ix, [], `${n} 不該收到狼的事件`);

    // 非狼的活人在狼人步驟送事件 → 丟棄
    for (const n of ['h3', 'h4', 'h5']) byName[n].socket.emit('ww:emote', { roomId, name: 'shake' });
    byName.h5.socket.emit('ww:throw', { roomId, item: 'tomato', target: r.id('h1') });
    byName.h5.socket.emit('ww:fuel', { roomId });
    await wait(200);
    assert.equal(byName.h1.ix.filter(e => e.from !== r.id('h1')).length, 0, '狼 h1 沒收到非狼送的東西（只有自己 nod 的回送）');
    assert.equal(byName.h2.ix.filter(e => e.from !== r.id('h1')).length, 0);
    for (const n of ['h3', 'h4', 'h5', 'h6']) assert.deepEqual(byName[n].ix, [], n);
    // 視圖也沒有任何夜視資料
    for (const n of ['h1', 'h3', 'h5']) assert.equal(byName[n].view.me.ghost, null, `${n} 沒有幽靈夜視`);
  } finally { L.config.timeScale = 0.005; }
});

test('互動 2：活人收不到神職選擇與幽靈事件；幽靈收得到狼的事件與神職選擇', async () => {
  L.config.timeScale = 1;
  try {
    const r = await interactionRoom('WW0102');
    const { ps, game, roomId, byName } = r;
    // h6 先出局（沒有遺言）= 幽靈
    const dead = game.seats.find(s => s.id === r.id('h6'));
    dead.alive = false; dead.cause = 'wolves';
    toNightStep(game, 'wolves'); kit.pushState(roomId);
    await until(() => byName.h6.view.me?.ghost?.wake?.step === 'wolves', 'ghost wake');
    assert.deepEqual([...byName.h6.view.me.ghost.wake.ids].sort(), [r.id('h1'), r.id('h2')].sort());

    byName.h1.socket.emit('ww:emote', { roomId, name: 'point', target: r.id('h5') });
    await until(() => byName.h6.ix.length === 1 && byName.h2.ix.length === 1, 'wolf + ghost receive');
    // 狼提名 → 幽靈看得到誰提名誰；活人看不到
    byName.h1.socket.emit('ww:night-act', { roomId, target: r.id('h5') });
    await until(() => byName.h6.view.me.ghost.picks[r.id('h1')]?.target === r.id('h5'), 'ghost sees wolf mark');
    assert.equal(byName.h6.view.me.ghost.picks[r.id('h1')].act, 'kill');

    // 預言家查驗：幽靈只看到「誰查了誰」，沒有結果
    game.night.wolfTarget = null;
    while (L.currentStep(game).step !== 'seer') L.advance(game, zero);
    game.endsAt = Date.now() + 1e7; kit.pushState(roomId);
    byName.h3.socket.emit('ww:night-act', { roomId, target: r.id('h1') });
    await until(() => byName.h6.view.me.ghost?.picks[r.id('h3')], 'ghost sees seer pick');
    const pick = byName.h6.view.me.ghost.picks[r.id('h3')];
    assert.deepEqual(pick, { step: 'seer', act: 'check', target: r.id('h1') });

    // 活人：視圖沒有 ghost、整個封包裡沒有 picks，也沒有任何 ix
    for (const n of ['h1', 'h2', 'h3', 'h4', 'h5']) {
      assert.equal(byName[n].view.me.ghost, null, `${n} 活人沒有幽靈視圖`);
      assert.ok(!JSON.stringify(byName[n].view).includes('"picks"'), `${n} 視圖不含神職選擇`);
    }
    for (const n of ['h3', 'h4', 'h5']) assert.deepEqual(byName[n].ix, [], `${n} 沒收到任何事件`);
    // 幽靈之間的頻道：只有幽靈收得到；活人送不出去
    byName.h5.socket.emit('ww:ghost-chat', { roomId, text: '我是活人' });
    byName.h6.socket.emit('ww:ghost-chat', { roomId, text: '只有幽靈聽得到' });
    await until(() => byName.h6.ix.some(e => e.kind === 'ghost-chat'), 'ghost chat echo');
    await wait(150);
    assert.equal(byName.h6.ix.filter(e => e.kind === 'ghost-chat').length, 1, '活人送的幽靈頻道被丟棄');
    for (const n of ['h1', 'h2', 'h3', 'h4', 'h5']) assert.ok(!byName[n].ix.some(e => e.kind === 'ghost-chat'), `${n} 沒收到幽靈頻道`);
  } finally { L.config.timeScale = 0.005; }
});

test('互動 3：遺言／開槍結束前收不到幽靈頻道與夜視，結束後收得到', async () => {
  L.config.timeScale = 1;
  try {
    const r = await interactionRoom('WW0103');
    const { game, roomId, byName } = r;
    const seat = n => game.seats.find(s => s.id === r.id(n));
    // h5 已是幽靈；h6 剛被放逐，正在留遺言
    seat('h5').alive = false; seat('h6').alive = false; seat('h6').cause = 'exile';
    game.round = 1; game.phase = 'lastwords'; game.actorId = r.id('h6'); game.queue = []; game.after = 'speak';
    game.endsAt = Date.now() + 1e7; kit.pushState(roomId);
    await until(() => byName.h5.view.me?.ghost && byName.h6.view.phase === 'lastwords', 'views');
    assert.equal(byName.h6.view.me.ghost, null, '遺言中還不是幽靈');

    byName.h5.socket.emit('ww:ghost-chat', { roomId, text: '狼是 1 和 2' });
    await until(() => byName.h5.ix.some(e => e.kind === 'ghost-chat'), 'h5 own echo');
    await wait(150);
    assert.ok(!byName.h6.ix.some(e => e.kind === 'ghost-chat'), '遺言前收不到幽靈頻道');
    // 遺言中的人自己送的幽靈頻道也丟棄；他的動作則給所有人
    byName.h6.socket.emit('ww:ghost-chat', { roomId, text: '我還在遺言' });
    byName.h6.socket.emit('ww:emote', { roomId, name: 'raise' });
    byName.h6.socket.emit('ww:throw', { roomId, item: 'tomato', target: r.id('h1') });
    await until(() => byName.h1.ix.some(e => e.kind === 'emote'), 'standing speaker emote');
    await wait(150);
    assert.ok(!byName.h1.ix.some(e => e.kind === 'throw'), '遺言者不能丟東西');
    assert.ok(!byName.h1.ix.some(e => e.kind === 'ghost-chat'));

    // 遺言結束 → 具幽靈資格
    L.endLastWords(game, r.id('h6'), zero);
    kit.pushState(roomId);
    await until(() => byName.h6.view.me.ghost !== null, 'h6 becomes ghost');
    await wait(700); // 幽靈頻道的冷卻
    byName.h5.socket.emit('ww:ghost-chat', { roomId, text: '歡迎加入' });
    await until(() => byName.h6.ix.some(e => e.kind === 'ghost-chat' && e.text === '歡迎加入'), 'h6 gets ghost chat after');
    assert.ok(!byName.h1.ix.some(e => e.kind === 'ghost-chat'));
  } finally { L.config.timeScale = 0.005; }
});

test('互動 4：發牌、夜晚（非狼）、觀戰者送出的互動不被轉發', async () => {
  L.config.timeScale = 1;
  try {
    const r = await interactionRoom('WW0104');
    const { ps, game, roomId, byName } = r;
    // 發牌中：所有種類都丟棄
    for (const n of ['h1', 'h3', 'h5']) {
      byName[n].socket.emit('ww:emote', { roomId, name: 'laugh' });
      byName[n].socket.emit('ww:head', { roomId, target: r.id('h2') });
      byName[n].socket.emit('ww:throw', { roomId, item: 'slipper', target: r.id('h2') });
      byName[n].socket.emit('ww:fuel', { roomId });
    }
    await wait(250);
    noIx(ps, '發牌');

    // 夜晚（女巫步驟）：狼、平民、神職都不能送
    toNightStep(game, 'witch'); kit.pushState(roomId);
    for (const n of ['h1', 'h3', 'h4', 'h5']) byName[n].socket.emit('ww:emote', { roomId, name: 'raise' });
    await wait(250);
    noIx(ps, '夜晚女巫步驟');

    // 白天：加入一位觀戰者，他送的東西不被轉發，他也收不到別人的
    toDay(game); kit.pushState(roomId);
    const spec = await connect('w0104spec');
    spec.socket.emit('room:join', { roomId, nickname: 'spec', playerId: spec.id });
    await until(() => spec.ack, 'spectator ack');
    spec.socket.emit('ww:emote', { roomId, name: 'laugh' });
    spec.socket.emit('ww:throw', { roomId, item: 'tomato', target: r.id('h1') });
    spec.socket.emit('ww:fuel', { roomId });
    spec.socket.emit('ww:head', { roomId, target: r.id('h1') });
    spec.socket.emit('ww:ghost-chat', { roomId, text: 'hi' });
    await wait(250);
    noIx(ps, '觀戰者送出');
    byName.h1.socket.emit('ww:emote', { roomId, name: 'laugh' });
    await until(() => byName.h5.ix.length === 1, 'day emote reaches players');
    assert.deepEqual(spec.ix, [], '觀戰者收不到任何互動');
  } finally { L.config.timeScale = 0.005; }
});

test('互動 5：冷卻由後端擋，短時間連送只轉發一次；房主可關閉丟東西', async () => {
  L.config.timeScale = 1;
  try {
    const r = await interactionRoom('WW0105');
    const { game, roomId, byName } = r;
    toDay(game); kit.pushState(roomId);
    await wait(50);
    for (let i = 0; i < 5; i++) byName.h5.socket.emit('ww:emote', { roomId, name: 'laugh' });
    for (let i = 0; i < 5; i++) byName.h5.socket.emit('ww:throw', { roomId, item: 'tomato', target: r.id('h1') });
    for (let i = 0; i < 5; i++) byName.h5.socket.emit('ww:fuel', { roomId });
    await until(() => byName.h2.ix.length >= 3, 'first of each');
    await wait(300);
    assert.equal(byName.h2.ix.filter(e => e.kind === 'emote').length, 1);
    assert.equal(byName.h2.ix.filter(e => e.kind === 'throw').length, 1);
    assert.equal(byName.h2.ix.filter(e => e.kind === 'fuel').length, 1);
    // 同一目標 2 秒內只能被砸一次（換一個人丟也一樣）
    byName.h6.socket.emit('ww:throw', { roomId, item: 'flower', target: r.id('h1') });
    await wait(200);
    assert.equal(byName.h2.ix.filter(e => e.kind === 'throw').length, 1, '同目標冷卻');
    // 房主關閉丟東西（經由設定動作，僅限大廳）→ 直接改 game 設定模擬房主在大廳設好的值
    game.settings.throwMode = 'off';
    byName.h6.socket.emit('ww:throw', { roomId, item: 'flower', target: r.id('h3') });
    await wait(200);
    assert.equal(byName.h2.ix.filter(e => e.kind === 'throw').length, 1, '整場關閉時不轉發');
    byName.h6.socket.emit('ww:emote', { roomId, name: 'shrug' });
    await until(() => byName.h2.ix.some(e => e.name === 'shrug'), 'emote still ok');
  } finally { L.config.timeScale = 0.005; }
});

test('互動 6：大廳互動只受冷卻限制（房主關閉丟東西也不影響），所有玩家都收得到', async () => {
  const roomId = 'WW0106';
  const [a, b] = await Promise.all(['la6', 'lb6'].map(connect));
  a.socket.emit('room:create', { roomId, nickname: 'la6', playerId: a.id, maxPlayers: 6, appId: 'werewolf' });
  await until(() => a.ack, 'host ack');
  b.socket.emit('room:join', { roomId, nickname: 'lb6', playerId: b.id });
  await until(() => b.ack && b.view?.phase === 'lobby', 'b lobby');
  a.socket.emit('ww:settings', { roomId, throwMode: 'off' });
  await until(() => b.view.settings.throwMode === 'off', 'host setting');
  a.socket.emit('ww:throw', { roomId, item: 'tomato', target: b.id });
  await until(() => b.ix.some(e => e.kind === 'throw' && e.item === 'tomato'), 'lobby throw delivered');
  assert.ok(a.ix.some(e => e.kind === 'throw'), '寄件者也收得到（同步自己的畫面）');
  a.socket.emit('ww:throw', { roomId, item: 'flower', target: b.id });
  await wait(150);
  assert.equal(b.ix.filter(e => e.kind === 'throw').length, 1, '冷卻');
});

test('互動 7：幽靈頻道有歷史，重連後從 me.ghostChat 拿回；活人的視圖沒有', async () => {
  L.config.timeScale = 1;
  try {
    const r = await interactionRoom('WW0107');
    const { game, roomId, byName } = r;
    const dead = game.seats.find(s => s.id === r.id('h6'));
    dead.alive = false; dead.cause = 'wolves';
    toDay(game); kit.pushState(roomId);
    await until(() => byName.h6.view.me?.ghost, 'ghost view');
    byName.h6.socket.emit('ww:ghost-chat', { roomId, text: '第一則' });
    await until(() => byName.h6.ix.some(e => e.kind === 'ghost-chat'), 'echo');
    assert.equal(byName.h6.ix.find(e => e.kind === 'ghost-chat').id, 1);
    await wait(700);
    byName.h6.socket.emit('ww:ghost-chat', { roomId, text: '第二則' });
    await until(() => byName.h6.ix.filter(e => e.kind === 'ghost-chat').length === 2, 'second');
    // 斷線重連
    byName.h6.socket.close();
    const again = await connect('WW0107h6b');
    again.socket.emit('room:join', { roomId, nickname: 'h6', playerId: byName.h6.id });
    await until(() => again.ack && again.view?.me?.ghostChat, 're-view');
    assert.deepEqual(again.view.me.ghostChat.map(m => m.text), ['第一則', '第二則']);
    for (const n of ['h1', 'h3', 'h5']) assert.equal(byName[n].view.me.ghostChat, null, `${n} 沒有幽靈頻道歷史`);
  } finally { L.config.timeScale = 0.005; }
});
