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
  await phase(ps, 'center');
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

test('完整一場：開局 → 中心 → 外圍 → 揭曉 → 投票 → 公布 → 最後一張 → 頒獎 → 回大廳', async () => {
  const ps = await makeRoom('NG0001', ['a1', 'b1', 'c1']);
  const [a, b] = ps;

  b.act('start');
  await until(() => b.last('ng:error')?.code, 'non-host start rejected');
  await start(ps);
  const board = b.last('ng:board');
  assert.equal(board.topics.length, 3);
  assert.ok(board.topics.every(t => t.type === 'word' && t.word));
  assert.equal(new Set(Object.values(view(b).tasks).map(t => t.image)).size, 3, '每人一張不同的圖');

  a.act('skip');
  await until(() => a.last('ng:error')?.code === 'BAD_PHASE', 'cannot skip drawing');

  for (let image = 0; image < 3; image++) {
    if (image === 0) {
      await drawRound(ps);
      // 筆跡比新一輪的狀態先到，開始畫時殘邊已經在手上
      const cells = b.log.findIndex(x => x.ev === 'ng:cells');
      const outer = b.log.findIndex(x => x.ev === 'ng:state' && x.data.phase === 'outer');
      assert.ok(cells >= 0 && cells < outer);
      assert.deepEqual(b.log[cells].data.cells.C, LINE);
    }
    while (view(a).phase === 'outer') await drawRound(ps);
    await phase(ps, 'reveal');
    const got = b.of('ng:cells').filter(d => d.image === image).flatMap(d => Object.keys(d.cells));
    assert.deepEqual([...new Set(got)].sort(), ['B', 'BL', 'BR', 'C', 'L', 'R', 'T', 'TL', 'TR']);

    a.act('skip');
    await phase(ps, 'vote');
    if (image === 0) {
      // 每人對每個獎投一格不是自己畫的
      for (const p of ps) {
        const cell = Object.entries(view(p).authors).find(([id, by]) => id !== 'C' && by !== p.id)[0];
        for (const award of ['evil', 'saver', 'ai']) p.act('vote', { award, cell });
      }
      await phase(ps, 'result');
      assert.ok(Object.keys(view(b).winners).length > 0);
    } else {
      a.act('skip');
      await phase(ps, 'result');
    }
    a.act('skip');
    if (image < 2) await until(() => ps.every(p => view(p).phase === 'outer' && view(p).imageIndex === image + 1), 'next image');
  }
  await phase(ps, 'finished');
  assert.ok(view(b).awards.length > 0);
  assert.equal(view(b).allAuthors.length, 3);

  a.act('restart');
  await phase(ps, 'waiting');
  await start(ps); // 同一間可以再開一場
  assert.ok(b.last('ng:board').gameId > board.gameId);
});

test('休息的人寫說明，下一張圖發給畫的人；切片模式全員同時畫、一輪就揭曉', async () => {
  const ps = await makeRoom('NG0006', ['a6', 'b6', 'c6', 'd6', 'e6']);
  const [host] = ps;
  await start(ps);
  await drawRound(ps); // 中心
  const writer = ps.find(p => view(p).writing);
  const { round, image, kind } = view(writer).writing;
  assert.deepEqual([image, kind, view(writer).tasks[writer.id]], [1, 'hint', undefined]);
  const { word } = writer.last('ng:board').topics[1];
  writer.act('note', { round, text: `是${word}喔` });
  await until(() => writer.last('ng:error')?.code === 'BAD_NOTE', 'answer rejected');
  writer.act('note', { round, text: '牠看起來很累' });
  await until(() => view(writer).writing?.text === '牠看起來很累', 'note saved');
  while (view(host).phase === 'outer') await drawRound(ps);
  for (const next of ['vote', 'result', 'outer']) { host.act('skip'); await phase(ps, next); }
  assert.deepEqual(Object.values(view(host).hints).map(h => h.text), Array(4).fill('牠看起來很累'));

  host.act('restart');
  await phase(ps, 'waiting');
  host.act('set-options', { layout: 'slices' });
  await until(() => view(ps[4]).options?.layout === 'slices', 'layout option');
  await start(ps);
  await drawRound(ps);
  assert.equal(host.last('ng:cells').layout, 's5');
  assert.equal(new Set(Object.values(view(host).tasks).map(t => t.cell)).size, 5, '每人一片');
  assert.ok(ps.every(p => !view(p).writing));
  await drawRound(ps);
  await phase(ps, 'reveal');
  host.clear();
  host.act('load', { image: 0, cells: ['C', 'S0', 'S4', 'S7'] });
  await host.wait('ng:cells');
  assert.deepEqual(Object.keys(host.last('ng:cells').cells), ['C', 'S0', 'S4']);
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
  s.act('load', { board: true, image: 0, cells: ['C', '__proto__', 'T'] });
  await s.wait('ng:cells');
  assert.deepEqual(Object.keys(s.last('ng:cells').cells), ['C']);
  assert.equal(s.last('ng:board').topics.length, 3);
});

test('斷線不卡住：其他人都送出後最多再等 5 秒；剩不到 3 人回大廳', { timeout: 20_000 }, async () => {
  const ps = await makeRoom('NG0003', ['a3', 'b3', 'c3', 'd3']);
  await start(ps);
  const [a, b, c, d] = ps;
  d.socket.close();
  await sleep(100);
  for (const p of [a, b, c]) p.act('submit', { ...view(p).tasks[p.id], ops: LINE });
  await until(() => view(a).phase === 'center' && view(a).endsAt - Date.now() < 5200, 'shortened');
  await until(() => view(a).phase === 'outer', 'moved on', 9000);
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

  await drawRound(ps);
  while (view(host).phase === 'outer') await drawRound(ps);
  await until(() => db._rows('nine_grid_photos').filter(r => r.played_at).length === 1, 'marked played');

  const del = key => fetch(`${api}/photos/${a.item.id}`, { method: 'DELETE', headers: { 'x-gallery-key': key } });
  assert.equal((await del(KEY('b4'))).status, 404, '不能刪別人的');
  assert.equal((await del(KEY('a4'))).status, 200);
  const mine = await (await fetch(`${api}/photos/mine`, { headers: { 'x-gallery-key': KEY('a4') } })).json();
  assert.equal(mine.items.length, 0);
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

test('資料庫壞掉或沒反應時照樣開局，改用文字題目', async () => {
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
    assert.ok(ps[0].last('ng:board').topics.every(t => t.type === 'word'));
    ps[0].act('restart');
    await phase(ps, 'waiting');
  }
});
