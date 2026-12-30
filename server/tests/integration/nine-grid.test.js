// ================================================================
//  九宮格失控修復 — 整合測試（真 socket.io ＋ 記憶體假 DB 與假 Storage）
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/nine-grid.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { makePhotoDb } = require('../helpers/photoDb');
const { startServer, until, sleep } = require('../helpers/socketRoom');
const { registerNamespace } = require('../../nine-grid/index');
const { createRouter } = require('../../nine-grid/routes');
const config = require('../../nine-grid/config');

let server, db, api, ns, web;
const KEY = name => `gallery-key-of-${name}-0123456789`;

before(async () => {
  process.env.NG_ADMIN_PASSWORD = 'secret';
  db = makePhotoDb();
  server = await startServer({ path: '/nine-grid', appId: 'nine-grid', register: (io) => { ns = registerNamespace(io, db); } });
  const app = express();
  app.use('/api', express.json({ limit: '100kb' }));
  app.use('/api/nine-grid', createRouter(ns.store, { onAdded: ns.onPhotoAdded }));
  web = http.createServer(app);
  await new Promise(r => web.listen(0, r));
  api = `http://localhost:${web.address().port}/api/nine-grid`;
});
after(() => { server.close(); web.close(); });

const LINE = [{ k: 'line', c: '#17181c', w: 15, t: 0, d: 120, p: '0,0,1024,1024' }];
const view = p => p.last('ng:state');
const phase = (ps, name) => until(() => ps.every(p => view(p)?.phase === name), `phase ${name}`);

async function makeRoom(roomId, names) {
  const ps = [await server.create(roomId, names[0])];
  for (const n of names.slice(1)) ps.push(await server.join(roomId, n));
  ps.forEach(p => { p.act = (ev, data = {}) => p.send(`ng:${ev}`, { roomId, ...data }); });
  await phase(ps, 'waiting');
  return ps;
}

async function start(ps) {
  ps[0].act('start');
  await phase(ps, 'outer');
}

// 每個人都送出自己這一輪的格子
async function drawRound(ps) {
  const before = view(ps[0]).endsAt;
  for (const p of ps) {
    const task = view(p).tasks[p.id];
    if (task) p.act('submit', { ...task, ops: LINE });
  }
  await until(() => ps.every(p => view(p).endsAt !== before || view(p).phase === 'finished'), 'next step');
}

const webp = (size = 200) => { const b = Buffer.alloc(size, 7); b.write('RIFF', 0, 'latin1'); b.write('WEBP', 8, 'latin1'); return b; };
async function upload(name, { full = webp(), thumb = webp() } = {}) {
  const form = new FormData();
  form.set('full', new Blob([full], { type: 'image/webp' }), 'full.webp');
  form.set('thumb', new Blob([thumb], { type: 'image/webp' }), 'thumb.webp');
  const res = await fetch(`${api}/photos`, { method: 'POST', headers: { 'x-gallery-key': KEY(name) }, body: form });
  return { status: res.status, ...await res.json() };
}

const setOptions = async (ps, options) => {
  ps[0].act('set-options', options);
  await until(() => ps.every(p => Object.entries(options).every(([k, v]) => view(p).options?.[k] === v)), 'options');
};

test('完整一場：開局 → 外圍 → 中間 → 一張張揭曉、投票、公布 → 頒獎 → 回大廳', async () => {
  const ps = await makeRoom('NG0001', ['a1', 'b1', 'c1']);
  const [a, b] = ps;

  b.act('start');
  await until(() => b.last('ng:error')?.code, 'non-host start rejected');
  await start(ps);
  const board = b.last('ng:board');
  assert.equal(board.topics.length, 3);
  assert.ok(board.topics.every(t => t.type === 'sample' && t.id), '沒有人上傳就用內建圖片');
  assert.equal(new Set(board.topics.map(t => t.id)).size, 3);

  a.act('skip');
  await until(() => a.last('ng:error')?.code === 'BAD_PHASE', 'cannot skip drawing');

  for (let round = 1; round <= 8; round++) {
    assert.deepEqual([view(a).phase, view(a).round, view(a).roundTotal], ['outer', round, 9]);
    assert.equal(new Set(Object.values(view(a).tasks).map(t => t.image)).size, 3, '每人畫不同的圖');
    await drawRound(ps);
  }
  await phase(ps, 'center');
  // 補中間之前，自己那張的 8 塊外圍都已經送到，而且沒有一塊是自己畫的
  for (const p of ps) {
    const { image } = view(p).tasks[p.id];
    const outer = p.log.findIndex(x => x.ev === 'ng:state' && x.data.phase === 'center');
    const got = p.log.slice(0, outer).filter(x => x.ev === 'ng:cells' && x.data.image === image).flatMap(x => Object.keys(x.data.cells));
    assert.equal(new Set(got).size, 8);
    assert.ok(!Object.values(view(p).authors).includes(p.id));
  }
  await drawRound(ps);

  for (let image = 0; image < 3; image++) {
    await until(() => ps.every(p => view(p).phase === 'reveal' && view(p).imageIndex === image), 'reveal');
    assert.equal(Object.keys(view(b).authors).length, 9);
    a.act('skip');
    await phase(ps, 'vote');
    if (image === 0) {
      for (const p of ps) {
        const [cell] = Object.entries(view(p).authors).find(([, by]) => by !== p.id);
        for (const award of ['evil', 'saver', 'ai']) p.act('vote', { award, cell });
      }
      await phase(ps, 'result');
      assert.ok(Object.keys(view(b).winners).length > 0);
    } else {
      a.act('skip');
      await phase(ps, 'result');
    }
    a.act('skip');
  }
  await phase(ps, 'finished');
  assert.ok(view(b).awards.length > 0);
  assert.equal(Object.keys(view(b).allAuthors).length, 3);

  a.act('restart');
  await phase(ps, 'waiting');
  await start(ps); // 同一間可以再開一場
  assert.ok(b.last('ng:board').gameId > board.gameId);
});

test('切片與速度：5 人切 4 片、5 輪；亂給的設定不收', async () => {
  const ps = await makeRoom('NG0006', ['a6', 'b6', 'c6', 'd6', 'e6']);
  const [host] = ps;
  await setOptions(ps, { layout: 'slices', speed: 'fast' });
  host.act('set-options', { layout: 'x', speed: 'x' });
  await sleep(50);
  assert.deepEqual([view(host).options.layout, view(host).options.speed], ['slices', 'fast']);
  await start(ps);
  assert.match(view(host).layout, /^m4-15-\d+$/);
  assert.equal(view(host).roundTotal, 5);
  assert.equal(view(host).endsAt - view(host).lookEndsAt, 60_000);
  for (let i = 0; i < 5; i++) await drawRound(ps);
  await phase(ps, 'reveal');
  host.clear();
  host.act('load', { image: 0, cells: ['C', 'S0', 'S3', 'S6', 'S9'] });
  await host.wait('ng:cells');
  assert.deepEqual(Object.keys(host.last('ng:cells').cells), ['C', 'S0', 'S3']);
});

test('中途加入是觀戰，可以補拿題目與筆跡；非法筆跡被拒絕', async () => {
  const ps = await makeRoom('NG0002', ['a2', 'b2', 'c2']);
  await start(ps);
  ps[1].act('submit', { ...view(ps[1]).tasks[ps[1].id], ops: [{ t: 'x' }] });
  await until(() => ps[1].last('ng:error')?.code === 'BAD_DRAWING', 'bad ops rejected');
  await drawRound(ps);

  const s = await server.join('NG0002', 's2');
  s.act = (ev, data = {}) => s.send(`ng:${ev}`, { roomId: 'NG0002', ...data });
  s.act('sync');
  await until(() => view(s)?.phase === 'outer', 'spectator view');
  assert.equal(view(s).tasks[s.id], undefined);
  const { image, cells } = ps[0].last('ng:cells');
  const [done] = Object.keys(cells);
  s.act('load', { board: true, image, cells: ['C', '__proto__', done] });
  await s.wait('ng:cells');
  assert.deepEqual(Object.keys(s.last('ng:cells').cells), [done], '還沒畫的不會送');
  assert.equal(s.last('ng:board').topics.length, 3);
});

test('斷線不卡住：其他人都送出後最多再等 5 秒；剩不到 3 人回大廳', { timeout: 20_000 }, async () => {
  const ps = await makeRoom('NG0003', ['a3', 'b3', 'c3', 'd3']);
  await start(ps);
  const [a, b, c, d] = ps;
  d.socket.close();
  await sleep(100);
  for (const p of [a, b, c]) p.act('submit', { ...view(p).tasks[p.id], ops: LINE });
  await until(() => view(a).round === 1 && view(a).endsAt - Date.now() < 5200, 'shortened');
  await until(() => view(a).round === 2, 'moved on', 9000);
  assert.equal(view(a).tasks[d.id], undefined, '斷線的人這一輪休息');
  assert.equal(view(a).imageCount, 4);

  c.send('room:leave', { roomId: 'NG0003', playerId: c.id });
  b.send('room:leave', { roomId: 'NG0003', playerId: b.id });
  await until(() => view(a).phase === 'waiting', 'back to lobby');
});

test('照片：上傳、房主只看得到房內玩家的、開局用照片當題目、玩過標記、刪除', async () => {
  const a = await upload('a4');
  assert.equal(a.status, 200);
  assert.equal((await upload('b4')).status, 200);
  assert.equal((await upload('stranger')).status, 200);
  assert.equal((await upload('a4', { full: Buffer.from('not an image at all') })).status, 400);
  assert.ok([400, 413].includes((await upload('a4', { full: webp(400_000) })).status));
  assert.ok(!JSON.stringify(db._rows('nine_grid_photos')).includes('gallery-key-of'), '鑰匙不進資料庫');

  const ps = await makeRoom('NG0004', ['a4', 'b4', 'c4']);
  ps.forEach(p => p.act('gallery', { galleryKey: KEY(p.name) }));
  const [host, guest] = ps;
  await sleep(50);
  guest.act('photos');
  await until(() => guest.last('ng:error'), 'only host sees photos');
  host.act('photos', {});
  const list = await host.wait('ng:photos');
  assert.deepEqual(list.items.map(i => i.owner), ['b4', 'a4'], '新的在前，沒有陌生人的');

  await upload('b4');
  await host.wait('ng:photo-added');

  host.act('set-options', { mode: 'pick', photoIds: [a.item.id, 'bad-id'] });
  await until(() => view(host).options?.mode === 'pick', 'options');
  assert.deepEqual(view(guest).options.photoIds, [a.item.id]);
  await start(ps);
  const topics = guest.last('ng:board').topics;
  assert.ok(topics.every(t => t.type === 'photo' && t.url && !t.photoId), '挑一張，其餘用房內照片補滿');
  assert.ok(topics.some(t => t.owner === 'a4'));

  while (view(host).phase !== 'reveal') await drawRound(ps);
  await until(() => db._rows('nine_grid_photos').filter(r => r.played_at).length === 1, 'marked played');

  const del = key => fetch(`${api}/photos/${a.item.id}`, { method: 'DELETE', headers: { 'x-gallery-key': key } });
  assert.equal((await del(KEY('b4'))).status, 404, '不能刪別人的');
  assert.equal((await del(KEY('a4'))).status, 200);
  const mine = await (await fetch(`${api}/photos/mine`, { headers: { 'x-gallery-key': KEY('a4') } })).json();
  assert.equal(mine.items.length, 0);
});

test('自己挑：伺服器圖庫看得到所有人的，可以和內建名畫混著挑', async () => {
  const far = await upload('far-away');
  const ps = await makeRoom('NG0007', ['a7', 'b7', 'c7']);
  ps.forEach(p => p.act('gallery', { galleryKey: KEY(p.name) }));
  const [host, guest] = ps;
  await sleep(50);
  host.act('photos', {});
  assert.deepEqual((await host.wait('ng:photos')).items, [], '房間內上傳：沒有陌生人的');

  host.clear();
  host.act('photos', { scope: 'server' });
  const list = await host.wait('ng:photos');
  assert.equal(list.scope, 'server');
  const item = list.items.find(i => i.id === far.item.id);
  assert.ok(item?.thumb);
  assert.equal(item.owner, undefined, '不在房裡的人不顯示名字');
  assert.ok(!JSON.stringify(list).includes('owner_id'));

  const photoIds = [far.item.id, 'mona-lisa'];
  host.act('set-options', { mode: 'pick', photoIds: [...photoIds, 'not-a-painting', 7] });
  await until(() => view(guest).options?.photoIds.length, 'options');
  assert.deepEqual(view(guest).options.photoIds, photoIds);
  await start(ps);
  const { topics } = guest.last('ng:board');
  assert.equal(topics.filter(t => t.type === 'photo').length, 1);
  assert.equal(topics.filter(t => t.id === 'mona-lisa').length, 1, '挑過的名畫不會再抽到');
  assert.equal(new Set(topics.map(t => t.id ?? t.url)).size, 3);
});

test('照片管理：要密碼；可以列出全部並刪除', async () => {
  const call = (path, opts = {}, password = 'secret') => fetch(`${api}/admin${path}`, { ...opts, headers: { 'content-type': 'application/json', 'x-admin-password': password } });
  assert.equal((await call('/photos', {}, 'wrong')).status, 401);
  const list = await (await call('/photos?order=old')).json();
  assert.equal(list.stats.total, list.items.length);
  assert.ok(list.stats.bytes > 0);
  assert.ok(list.items[0].at <= list.items.at(-1).at);
  const res = await (await call('/photos', { method: 'DELETE', body: JSON.stringify({ ids: list.items.map(i => i.id) }) })).json();
  assert.equal(res.deleted, list.items.length);
  assert.equal(db.files.size, 0, '檔案一起刪');
});

test('資料庫壞掉或沒反應時照樣開局，改用內建圖片', async () => {
  const ps = await makeRoom('NG0005', ['a5', 'b5', 'c5']);
  ps.forEach(p => p.act('gallery', { galleryKey: KEY(p.name) }));
  const { from } = db;
  const broken = {
    壞掉: () => { throw new Error('table missing'); },
    沒反應: () => { const q = { in: () => q, order: () => q, limit: () => new Promise(() => {}) }; return q; },
  };
  config.PHOTO_WAIT_MS = 100;
  for (const select of Object.values(broken)) {
    db.from = name => (name === 'nine_grid_photos' ? { select } : from(name));
    try { await start(ps); } finally { db.from = from; }
    assert.ok(ps[0].last('ng:board').topics.every(t => t.type === 'sample'));
    ps[0].act('restart');
    await phase(ps, 'waiting');
  }
  // 挑的是名畫：讀不到照片也照樣用
  await setOptions(ps, { mode: 'pick' });
  ps[0].act('set-options', { photoIds: ['wave', 'hare'] });
  await until(() => view(ps[0]).options.photoIds.length === 2, 'picked');
  db.from = name => (name === 'nine_grid_photos' ? { select: broken.壞掉 } : from(name));
  try { await start(ps); } finally { db.from = from; }
  const ids = ps[0].last('ng:board').topics.map(t => t.id);
  assert.ok(ids.includes('wave') && ids.includes('hare'));
  assert.equal(new Set(ids).size, 3);
});
