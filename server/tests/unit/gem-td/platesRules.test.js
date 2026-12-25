'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, runWave, placeAnywhere, putTower, putWalls } = require('./platesHelpers');

const plateOf = (kind, cells = [[0, 0]], level = 1) => ({ kind, level, cells });

test('開場：先擺滿 opening 盤才開第一波，之後每波擺 perWave 盤', async () => {
  const G = await load();
  for (const id of Object.keys(G.MAPS)) {
    const S = G.create({ map: id, seed: 5 }), { opening, perWave } = G.MAPS[id];
    for (let i = 0; i < opening; i++) { assert.equal(S.wave, 0, `${id} 第 ${i} 盤還不能開波`); placeAnywhere(G, S); }
    assert.equal(S.wave, 1);
    runWave(G, S);
    for (let i = 0; i < perWave; i++) { assert.equal(S.wave, 1); placeAnywhere(G, S); }
    assert.equal(S.wave, 2);
  }
});

test('會開波的那一盤要等蟲子出完，前面幾盤可以邊打邊擺', async () => {
  const G = await load();
  const S = G.create({ map: 'l', seed: 2 });
  for (let i = 0; i < G.MAPS.l.opening; i++) placeAnywhere(G, S);
  assert.ok(S.queue.length > 0);
  assert.ok(placeAnywhere(G, S) && placeAnywhere(G, S), '還差兩盤以上：可以先擺');
  assert.equal(S.toWave, 1);
  assert.equal(G.canPlace(S), false);
  assert.equal(G.place(S, 0, 1, 1).reason, '等這波蟲子出完');
});

test('不能把路封死，也不能壓在蟻窩、蛋糕或別的塔上', async () => {
  const G = await load();
  const S = G.create({ map: 's', seed: 1 }), { start, cake, cols } = S.map;
  assert.equal(G.check(S, plateOf('G'), start.x, start.y).ok, false);
  assert.equal(G.check(S, plateOf('G'), cake.x, cake.y).ok, false);
  await putWalls(G, S, Array.from({ length: cols - 1 }, (_, x) => [x, 4]));
  assert.equal(G.check(S, plateOf('G'), cols - 1, 4).reason, '不能把路封死');
  putTower(G, S, 'R', 0, 2);
  assert.equal(G.check(S, plateOf('G'), 0, 2).reason, '不同款不能疊');
  assert.ok(G.check(S, plateOf('R'), 0, 2).merge);
});

test('亂擺一整局：每一步都走得到蛋糕，走路的蟲子不會被困住', async () => {
  const G = await load();
  for (const [seed, map, wide] of [[1, 's', false], [2, 'm', true], [3, 'l', false]]) {
    const S = G.create({ seed, map, wide, unlocked: 5 }), rng = G.makeRng(seed);
    S.lives = S.maxLives = 1e6;
    for (let i = 0; i < 40000 && !S.over; i++) {
      if (S.offer) G.takeCard(S, S.offer[0]);
      if (G.canPlace(S) && i % 7 === 0) {
        const plate = Math.floor(rng() * 3);
        G.rotate(S.plates[plate]);
        G.place(S, plate, Math.floor(rng() * S.map.cols), Math.floor(rng() * S.map.rows));
      }
      G.step(S, 0.05);
      assert.ok(G.pathLen(S) > 0);
      for (const m of S.mobs) if (!m.flying) assert.ok(S.dist[G.idx(S.map, m.nx, m.ny)] >= 0, '蟲子走到死路');
    }
    assert.equal(S.over, 'win', `${map} 應該能打完`);
  }
});

test('合成：同款升級、餅乾換金幣；滿級後每次強化；滿級＋食譜卡就變身', async () => {
  const G = await load();
  const S = G.create({ map: 's', seed: 1 });
  const t = putTower(G, S, 'G', 1, 1);
  S.plates[0] = plateOf('G', [[0, 0], [1, 0], [2, 0]], 2);
  assert.ok(G.place(S, 0, 1, 1).merge);
  assert.equal(t.level, 3);
  assert.equal(S.coins, 4);
  runWave(G, S);
  S.plates[0] = plateOf('G');
  G.place(S, 0, 1, 1);
  assert.deepEqual([t.level, t.plus], [3, 1]);
  S.offer = ['mint'];
  G.takeCard(S, 'mint');
  assert.equal(t.level, G.EVOLVED);
  assert.equal(S.stats.evolves, 1);
});

test('最後一擊同時升級，仍然算通關（不會卡在選卡）', async () => {
  const G = await load();
  const S = G.create({ map: 's', seed: 1 });
  Object.assign(S, { wave: G.WAVES, fighting: true, xp: G.xpNeed(0) });
  G.step(S, 0.05);
  assert.equal(S.over, 'win');
  assert.equal(S.offer, null);
});

test('等選卡時時間停住，但手上那盤還是放得下去', async () => {
  const G = await load();
  const S = G.create({ map: 's', seed: 1 });
  S.offer = ['mint', 'lava', 'ice'];
  const before = S.time;
  G.step(S, 0.05);
  assert.equal(S.time, before);
  assert.ok(placeAnywhere(G, S));
  assert.equal(S.wave, 1);
  G.step(S, 0.05);
  assert.equal(S.time, before, '選完卡才繼續');
  assert.ok(G.takeCard(S, 'mint'));
  G.step(S, 0.05);
  assert.ok(S.time > before);
});

test('第 20 波放完就不能再放；通關後可以接無盡', async () => {
  const G = await load();
  const S = G.create({ map: 's', seed: 1 });
  Object.assign(S, { wave: G.WAVES, fighting: true });
  assert.equal(G.canPlace(S), false);
  assert.equal(G.goEndless(S), false);
  G.step(S, 0.05);
  assert.ok(G.goEndless(S));
  assert.ok(G.canPlace(S));
  assert.ok(placeAnywhere(G, S));
  assert.equal(S.wave, G.WAVES + 1);
  assert.ok(S.queue.length > 0);
});

test('金幣不夠不能換盤、不能挖餅乾；湯匙只能挖餅乾', async () => {
  const G = await load();
  const S = G.create({ map: 's', seed: 1 });
  S.grid[G.idx(S.map, 2, 2)] = G.WALL;
  assert.equal(G.reroll(S), false);
  assert.equal(G.spoon(S, 2, 2), false);
  S.coins = 100;
  putTower(G, S, 'G', 4, 4);
  assert.equal(G.spoon(S, 4, 4), false);
  assert.ok(G.spoon(S, 2, 2));
  assert.equal(S.coins, 100 - G.SPOON_COST);
  assert.ok(G.reroll(S));
  assert.equal(G.rerollCost(S.rerolls) > G.rerollCost(0), true);
});

test('路線捷徑：沒碰到路線的盤子，答案要和重新計算一樣', async () => {
  const G = await load();
  const S = G.create({ map: 'm', seed: 9 });
  for (let i = 0; i < 3; i++) placeAnywhere(G, S, i % 2 === 1);
  assert.equal(S.mobs.length, 0);
  for (let y = 0; y < S.map.rows; y++) for (let x = 0; x < S.map.cols; x++) {
    const plate = plateOf('X', [[0, 0], [1, 0]]), quick = G.check(S, plate, x, y);
    // 放一隻站在蟻窩的蟲子就會走完整計算
    const { start, enter } = S.map;
    S.mobs = [{ flying: false, cx: start.x - enter[0], cy: start.y - enter[1], nx: start.x, ny: start.y }];
    const full = G.check(S, plate, x, y);
    S.mobs = [];
    assert.deepEqual([quick.ok, quick.gain, quick.route?.length], [full.ok, full.gain, full.route?.length], `(${x}, ${y})`);
  }
});

test('食譜卡、變身塔用到的圖片都存在', async () => {
  const G = await load();
  const dir = path.join(__dirname, '../../../../vue-app/public/gem-td');
  if (!fs.existsSync(dir)) return; // 只部署 server 資料夾時沒有前端素材
  const need = [...Object.values(G.CARDS).map(c => c.img), ...Object.entries(G.KINDS).flatMap(([k, v]) => [`towers/${k}`, `towers/${v.evo}`]), ...Object.keys(G.MOBS).map(m => `monsters/${m}`)];
  for (const img of need) assert.ok(fs.existsSync(path.join(dir, `${img}.webp`)), img);
  for (const [id, c] of Object.entries(G.CARDS)) if (c.kind) assert.equal(G.KINDS[c.kind].key, id);
});
