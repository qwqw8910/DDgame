'use strict';

// 可解性（規格 §4）：用歸納法保證「任意區塊串接都走得完」。
//
// 標準狀態 = 站穩在地板或天花板、翻轉冷卻已結束、位在區塊右側的銜接欄內（見 helpers.standardGoal）。
// 對每個模板（含上下鏡像）、它可能出現的每一組速度（前一塊速度 → 本塊速度）、
// 從前一塊右側銜接欄內的多個起點、地板或天花板出發，搜尋 bot 都必須找得到一條路，
// 走到「本塊右側銜接欄內的標準狀態」。起跑區塊同樣要滿足。
// 這樣一來，任意區塊串接都一定走得完，不必窮舉三塊、四塊的組合。bot 很保守：撞牆停住也算失敗。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { config, chunks, loadSim, solve, standardGoal } = require('./helpers');

const variants = t => (t.mirror ? [[t.grid, ''], [t.mirrored, "'"]] : [[t.grid, '']]);
const TILE_FP = config.tile * config.fp;
const CHUNK_FP = config.chunkCols * TILE_FP;
// 前一塊右側銜接欄內的起點：最前、中間幾格、最後一個子單位（緊貼本塊左緣，助跑最短）
const SEAM_FP = config.seamCols * TILE_FP;
const OFFSETS = [0, TILE_FP / 2, TILE_FP, (TILE_FP * 3) / 2, SEAM_FP - 1].map(o => CHUNK_FP - SEAM_FP + o);

test('物理鏡像對稱：上下鏡像的模板，從對面進場，結果一樣', async () => {
  const sim = await loadSim();
  const t = sim.compileTemplates(config, chunks);
  const speed = config.speed.levels[3];
  for (const tpl of t.list.filter(x => x.mirror)) {
    const a = solve(sim, [{ grid: tpl.grid, speed }], false);
    const b = solve(sim, [{ grid: tpl.mirrored, speed }], true);
    assert.deepEqual(a, b, tpl.id);
  }
});

test('每個模板：從前一塊的標準狀態一定能走到自己的標準狀態（所有可能的速度組合、起點、地板/天花板）', async () => {
  const sim = await loadSim();
  const t = sim.compileTemplates(config, chunks);
  const d = config.difficulty;
  const lastI = Math.max(d.startChunks + d.maxTier * d.chunksPerTier, (config.speed.levels.length - 1) * config.speed.chunksPerLevel) + 1;
  // 每個模板可能出現的（前一塊速度, 本塊速度）組合
  const cases = new Map(); // key → { tpl, sa, sb }
  for (let i = 1; i <= lastI; i++) {
    const sa = config.speed.levels[sim.speedLevelOf(config, i - 1)];
    const sb = config.speed.levels[sim.speedLevelOf(config, i)];
    for (const { t: tpl } of sim.poolFor(config, t, i)) cases.set(`${tpl.id}|${sa}|${sb}`, { tpl, sa, sb });
  }
  const goal = standardGoal(1);
  const failures = [];
  let count = 0;
  for (const { tpl, sa, sb } of cases.values()) {
    for (const [grid, tag] of variants(tpl)) {
      for (const off of OFFSETS) {
        for (const onCeiling of [false, true]) {
          count++;
          // 前一塊的內容不重要：起點在它的右側銜接欄（必定是平地）
          const ok = solve(sim, [{ grid: t.start.grid, speed: sa }, { grid, speed: sb }], onCeiling, { startX: off, ...goal });
          if (!ok) failures.push(`${tpl.id}${tag} 速度 ${sa}→${sb} 起點 +${off} ${onCeiling ? '天花板' : '地板'}`);
        }
      }
    }
  }
  assert.ok(count > 1000, `測了 ${count} 組`);
  assert.deepEqual(failures.slice(0, 400), [], `共 ${failures.length} 組失敗`);
});

test('起跑：開局位置能走到最後一個起跑區塊的標準狀態（之後接第一個隨機區塊）', async () => {
  const sim = await loadSim();
  const t = sim.compileTemplates(config, chunks);
  const seq = Array.from({ length: config.difficulty.startChunks + 1 }, (_, i) => ({ grid: t.start.grid, speed: config.speed.levels[sim.speedLevelOf(config, i)] }));
  for (const onCeiling of [false, true]) {
    const ok = solve(sim, seq, onCeiling, { startX: config.physics.startX, ...standardGoal(config.difficulty.startChunks - 1) });
    assert.ok(ok, onCeiling ? '天花板' : '地板');
  }
});

test('歸納法的抽查：把真實生成的 40 個區塊串起來，bot 從頭跑得到底', async () => {
  const sim = await loadSim();
  const t = sim.compileTemplates(config, chunks);
  for (const seed of [11, 222, 3333]) {
    const seq = Array.from({ length: 40 }, (_, i) => sim.generateChunk(config, t, seed, i + 20));
    const ok = solve(sim, seq, false, { maxStates: 2000000 });
    assert.ok(ok, `seed ${seed}`);
  }
});
