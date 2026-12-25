'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, runWave, placeAnywhere } = require('./platesHelpers');

const DIR = path.join(__dirname, '../../../gem-td/plates');
const loadBots = () => import('../../../gem-td/plates/balance.mjs');
const strip = S => JSON.stringify({ ...S, events: [], route: null });

test('確定性：同種子＋同操作，整局結果完全相同', async () => {
  const { play } = await loadBots();
  for (const map of ['s', 'm']) assert.equal(strip(play(3, 1, undefined, { map })), strip(play(3, 1, undefined, { map })));
});

test('存檔：打到一半存成 JSON 再接回來，結果與一路打完相同', async () => {
  const G = await load();
  const run = (reload) => {
    let S = G.create({ map: 's', seed: 11, unlocked: 5 });
    for (let w = 0; w < 12 && !S.over; w++) {
      placeAnywhere(G, S, w % 2 === 1);
      for (let i = 0; i < 30; i++) G.step(S, 0.05);
      if (reload) S = JSON.parse(JSON.stringify(S));
      runWave(G, S);
    }
    return S;
  };
  assert.equal(strip(run(true)), strip(run(false)));
});

test('今日挑戰：玩法不同、桌子方向不同，每次發的盤子都一樣', async () => {
  const G = await load();
  const deals = (seed, fromEnd, wide) => {
    const S = G.create({ map: 'm', seed, wide, unlocked: G.UNLOCKS.length, fair: true }), seen = [];
    S.lives = S.maxLives = 1e6;
    while (!S.over && S.wave < G.WAVES) {
      seen.push(JSON.stringify(S.plates.slice(0, 3)));
      assert.ok(placeAnywhere(G, S, fromEnd));
      runWave(G, S, { card: fromEnd ? 1 : 0 });
    }
    return seen;
  };
  for (const seed of [20261225, 7]) {
    const a = deals(seed, false, false);
    assert.equal(a.length, G.MAPS.m.opening + G.MAPS.m.perWave * (G.WAVES - 1));
    assert.deepEqual(deals(seed, true, false), a);
    assert.deepEqual(deals(seed, true, true), a);
  }
});

test('重抽不影響下一手的盤子', async () => {
  const G = await load();
  const next = (rerolls) => {
    const S = G.create({ map: 's', seed: 4, fair: true });
    S.coins = 100;
    for (let i = 0; i < rerolls; i++) G.reroll(S);
    G.snack(S, 0);
    return JSON.stringify(S.plates);
  };
  assert.equal(next(0), next(2));
});

test('規則檔不用會因瀏覽器而不同的算法，也不碰畫面', () => {
  for (const f of fs.readdirSync(DIR).filter(n => n !== 'balance.mjs')) {
    const src = fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(src, /Math\.(random|pow|hypot|sin|cos|exp|log)|\*\*|Date\.|performance|window|document/, f);
  }
});

test('平衡：會玩的人過得了，只合成或只蓋路過不了', async () => {
  const { play, BOTS } = await loadBots();
  const wins = (bot, n) => Array.from({ length: n }, (_, i) => play(i + 1, bot[1], bot[2], { map: 's' })).filter(S => S.over === 'win').length;
  const [, , good, mergeOnly, mazeOnly] = BOTS;
  assert.ok(wins(good, 12) >= 4, '會玩的機器人 12 局至少過 4 局');
  assert.ok(wins(mergeOnly, 12) <= 4);
  assert.ok(wins(mazeOnly, 12) <= 1);
});
