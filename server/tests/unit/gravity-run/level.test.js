'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { config, chunks, loadSim } = require('./helpers');

const sameChunk = (a, b) => {
  assert.equal(a.templateId, b.templateId);
  assert.equal(a.mirrored, b.mirrored);
  assert.equal(a.speed, b.speed);
  assert.deepEqual(Array.from(a.grid), Array.from(b.grid));
};

test('模板：全部能編譯、尺寸正確、左右銜接欄是平地、id 不重複', async () => {
  const sim = await loadSim();
  const t = sim.compileTemplates(config, chunks);
  assert.ok(t.list.length >= 12, '至少 12 個模板');
  const ids = new Set(t.list.map(x => x.id));
  assert.equal(ids.size, t.list.length);
  for (let tier = 0; tier <= config.difficulty.maxTier; tier++) {
    assert.ok(t.list.some(x => x.tier === tier), `tier ${tier} 至少一個模板`);
  }
});

test('模板格式錯誤會被拒絕（銜接欄有障礙、列數不對、未知字元）', async () => {
  const sim = await loadSim();
  const good = chunks.start.rows;
  const bad1 = good.slice(); bad1[13] = '#' + bad1[13].slice(1);
  assert.throws(() => sim.compileTemplates(config, { start: chunks.start, templates: [{ id: 'x', rows: bad1 }] }), /平地/);
  assert.throws(() => sim.compileTemplates(config, { start: chunks.start, templates: [{ id: 'x', rows: good.slice(1) }] }), /列/);
  const bad3 = good.slice(); bad3[5] = '..@' + bad3[5].slice(3);
  assert.throws(() => sim.compileTemplates(config, { start: chunks.start, templates: [{ id: 'x', rows: bad3 }] }), /未知字元/);
});

test('區塊生成：只由 (seed, i) 決定，與產生順序、快取無關', async () => {
  const sim = await loadSim();
  const t = sim.compileTemplates(config, chunks);
  const seq = sim.createLevel(config, t, 777);
  for (let i = 0; i < 80; i++) seq.chunk(i);
  const direct = sim.createLevel(config, t, 777);
  for (const i of [79, 3, 50, 0, 41]) {
    sameChunk(direct.chunk(i), seq.chunk(i));
    sameChunk(sim.generateChunk(config, t, 777, i), seq.chunk(i));
  }
});

test('區塊生成：不同 seed 產生不同關卡；起跑區塊固定是平地', async () => {
  const sim = await loadSim();
  const t = sim.compileTemplates(config, chunks);
  const sig = seed => Array.from({ length: 40 }, (_, i) => {
    const c = sim.generateChunk(config, t, seed, i);
    return `${c.templateId}${c.mirrored ? "'" : ''}`;
  }).join(',');
  assert.notEqual(sig(1), sig(2));
  assert.equal(sig(5), sig(5));
  for (let i = 0; i < config.difficulty.startChunks; i++) {
    assert.equal(sim.generateChunk(config, t, 5, i).templateId, 'start');
  }
});

test('難度與速度：tier 與速度階隨區塊序號遞增並封頂；模板不會早於自己的 tier 出現', async () => {
  const sim = await loadSim();
  const t = sim.compileTemplates(config, chunks);
  let prevTier = -1;
  let prevLevel = 0;
  for (let i = 0; i < 200; i++) {
    const tier = sim.tierOf(config, i);
    const lvl = sim.speedLevelOf(config, i);
    assert.ok(tier >= prevTier && tier <= config.difficulty.maxTier);
    assert.ok(lvl >= prevLevel && lvl < config.speed.levels.length);
    prevTier = tier; prevLevel = lvl;
  }
  for (let seed = 1; seed <= 20; seed++) {
    for (let i = 0; i < 60; i++) {
      const c = sim.generateChunk(config, t, seed, i);
      assert.ok(c.tier <= sim.tierOf(config, i), `seed ${seed} chunk ${i}: ${c.templateId}`);
      assert.equal(c.speed, config.speed.levels[sim.speedLevelOf(config, i)]);
    }
  }
});

test('區塊選擇大致平均：長跑下每個模板都會出現', async () => {
  const sim = await loadSim();
  const t = sim.compileTemplates(config, chunks);
  const seen = new Map();
  for (let seed = 1; seed <= 30; seed++) {
    for (let i = 30; i < 90; i++) {
      const id = sim.generateChunk(config, t, seed, i).templateId;
      seen.set(id, (seen.get(id) ?? 0) + 1);
    }
  }
  for (const tpl of t.list) assert.ok((seen.get(tpl.id) ?? 0) > 20, `${tpl.id} 出現 ${seen.get(tpl.id)}`);
});
