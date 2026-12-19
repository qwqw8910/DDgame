'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { config, chunks, loadSim, solve } = require('./helpers');

const SIM_DIR = path.join(__dirname, '../../../gravity-run/sim');

// 用搜尋 bot 在真實生成的關卡上找一串能活很久的翻轉序列（比亂按更能覆蓋各種障礙）
async function longRun(seed, nChunks) {
  const sim = await loadSim();
  const t = sim.compileTemplates(config, chunks);
  const seq = Array.from({ length: nChunks }, (_, i) => sim.generateChunk(config, t, seed, i));
  const flips = solve(sim, seq, false, { startX: config.physics.startX });
  assert.ok(flips, `seed ${seed} 前 ${nChunks} 區塊應可解`);
  return flips;
}

function replay(sim, { seed, players = 1, mode = 'endless', flipsByPlayer, ticks }) {
  const s = sim.createSim({ config, chunks, seed, players, mode });
  const sets = flipsByPlayer.map(f => new Set(f));
  for (let t = 1; t <= ticks && !s.isOver(); t++) {
    let mask = 0;
    sets.forEach((set, i) => { if (set.has(t)) mask |= 1 << i; });
    s.step(mask);
  }
  return s;
}

test('確定性：同 seed + 同翻轉序列重播 1000 次，狀態逐位元相同', async () => {
  const sim = await loadSim();
  const seed = 20261219;
  const flips = await longRun(seed, 12);
  const ticks = flips[flips.length - 1] + 600;
  const first = replay(sim, { seed, flipsByPlayer: [flips], ticks });
  const ref = JSON.stringify(first.state);
  const refHash = first.hash();
  // 搜尋 bot 找到的路在真正的模擬裡也要能走通（bot 與核心是同一份物理）
  assert.ok(first.distance(0) >= 12 * config.chunkCols - 4, `跑了 ${first.distance(0)} m`);
  for (let k = 0; k < 1000; k++) {
    const s = replay(sim, { seed, flipsByPlayer: [flips], ticks });
    assert.equal(s.hash(), refHash);
    if (k % 100 === 0) assert.equal(JSON.stringify(s.state), ref);
  }
});

test('確定性：狀態全是整數，可 JSON 往返', async () => {
  const sim = await loadSim();
  const s = replay(sim, { seed: 3, players: 4, mode: 'local', flipsByPlayer: [[5, 40], [9], [20, 60], []], ticks: 300 });
  const walk = (v) => {
    if (typeof v === 'number') assert.ok(Number.isInteger(v), `非整數 ${v}`);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(s.state);
  assert.deepEqual(JSON.parse(JSON.stringify(s.snapshot())), s.snapshot());
});

test('snapshot / restore：中途存檔再還原，結果與一路跑到底相同', async () => {
  const sim = await loadSim();
  const seed = 4242;
  const r = sim.mulberry32(9);
  const masks = Array.from({ length: 900 }, () => (r() % 23 === 0 ? r() & 0b1111 : 0));
  const a = sim.createSim({ config, chunks, seed, players: 4, mode: 'local' });
  const b = sim.createSim({ config, chunks, seed, players: 4, mode: 'local' });
  let snap = null;
  for (let t = 0; t < masks.length; t++) {
    a.step(masks[t]);
    b.step(masks[t]);
    if (t === 300) snap = b.snapshot();
    if (t === 500) b.restore(snap); // 倒回 301 tick 後的狀態，下面重跑 301..899
  }
  const c = sim.createSim({ config, chunks, seed, players: 4, mode: 'local' });
  c.restore(snap);
  for (let t = 301; t < masks.length; t++) c.step(masks[t]);
  assert.equal(c.hash(), a.hash());
  assert.throws(() => c.restore({ ...snap, seed: snap.seed + 1 }), /seed/);
});

test('多角色互不影響：4 人同場的每名角色，物理軌跡與各自單人跑完全相同', async () => {
  const sim = await loadSim();
  const seed = 31337;
  const r = sim.mulberry32(77);
  const flipsByPlayer = [0, 1, 2, 3].map(() => {
    const f = [];
    for (let t = 1; t < 1500; t++) if (r() % 19 === 0) f.push(t);
    return f;
  });
  const P = sim.physicsParams(config);
  // 同場：local 模式（追擊線＝鏡頭左緣，會被領先者拉動，所以只比對「非被追上」的物理）
  const multi = sim.createSim({ config, chunks, seed, players: 4, mode: 'local' });
  const solos = flipsByPlayer.map((_, i) => {
    const s = sim.createSim({ config, chunks, seed, players: 1, mode: 'race' });
    // 單人版從同一個起跑面出發（奇數號在天花板）
    s.state.chars[0] = sim.makeChar(P, i % 2 === 1);
    return s;
  });
  const sets = flipsByPlayer.map(f => new Set(f));
  let compared = 0;
  for (let t = 1; t < 1500; t++) {
    let mask = 0;
    sets.forEach((set, i) => { if (set.has(t)) mask |= 1 << i; });
    if (multi.isOver()) break; // 剩 1 人時同機模式結束，之後不再比較
    multi.step(mask);
    solos.forEach((s, i) => { if (!s.isOver()) s.step(sets[i].has(t) ? 1 : 0); });
    multi.state.chars.forEach((c, i) => {
      const solo = solos[i].state.chars[0];
      if (!c.alive || !solo.alive) return;
      assert.deepEqual({ x: c.x, y: c.y, vy: c.vy, g: c.g, cd: c.cd, flips: c.flips },
        { x: solo.x, y: solo.y, vy: solo.vy, g: solo.g, cd: solo.cd, flips: solo.flips }, `t=${t} 角色 ${i}`);
      compared++;
    });
  }
  assert.ok(compared > 200);
  // 非「被追上」的死亡，死亡 tick 必須相同
  multi.state.chars.forEach((c, i) => {
    const solo = solos[i].state.chars[0];
    if (!c.alive && c.death !== sim.DEATH_CAUGHT && !solo.alive && solo.death !== sim.DEATH_CAUGHT) {
      assert.equal(c.deathTick, solo.deathTick);
    }
  });
});

test('互不碰撞：兩名角色完全重疊也各自照常前進', async () => {
  const sim = await loadSim();
  const s = sim.createSim({ config, chunks, seed: 1, players: 2, mode: 'local' });
  s.state.chars[1] = { ...s.state.chars[0] };
  for (let t = 0; t < 60; t++) s.step(0);
  const [a, b] = s.state.chars;
  assert.equal(a.x, b.x);
  assert.equal(a.y, b.y);
  assert.ok(a.alive && b.alive);
});

test('翻轉冷卻：6 tick 內的第二次翻轉被忽略，第 6 tick 才能再翻', async () => {
  const sim = await loadSim();
  const s = sim.createSim({ config, chunks, seed: 1, players: 1 });
  const cd = config.physics.flipCooldownTicks;
  const ev1 = s.step(1);
  assert.ok(ev1[0] & sim.EV_FLIP);
  for (let k = 1; k < cd; k++) assert.equal(s.step(1)[0] & sim.EV_FLIP, 0, `第 ${k} tick 不能翻`);
  assert.ok(s.step(1)[0] & sim.EV_FLIP);
  assert.equal(s.state.chars[0].flips, 2);
});

test('死亡：掉出地板缺口、撞尖刺、卡牆被追上', async () => {
  const sim = await loadSim();
  const P = sim.physicsParams(config);
  const T = config.tile * config.fp;
  const grid = (mut) => {
    const rows = chunks.start.rows.map(r => r.split(''));
    mut(rows);
    return rows.map(r => r.join(''));
  };
  const run = (rows, mode = 'endless') => {
    const tpl = sim.compileTemplates(config, { start: chunks.start, templates: [{ id: 'x', rows }] });
    const level = sim.createFixedLevel(config, [{ grid: tpl.list[0].grid, speed: config.speed.levels[0] }]);
    const c = sim.makeChar(P, false, 0);
    for (let t = 1; t < 400 && c.alive; t++) sim.stepChar(c, false, level, P, t);
    return c;
  };
  const gap = run(grid(g => { for (let c = 8; c < 14; c++) g[14][c] = '.'; }));
  assert.equal(gap.death, sim.DEATH_FALL);
  const spike = run(grid(g => { for (let c = 8; c < 14; c++) g[13][c] = '^'; }));
  assert.equal(spike.death, sim.DEATH_SPIKE);
  const wall = run(grid(g => { for (let r = 9; r < 14; r++) g[r][10] = '#'; }));
  assert.ok(wall.alive, '撞牆本身不死');
  assert.equal(wall.x + P.size, 10 * T, '貼齊牆面');
  assert.ok(wall.blockedTicks > 0);

  // 整合：一直卡在原地（每 tick 把 x 拉回原處，等同卡牆）的角色會被追擊線追上
  const s = sim.createSim({ config, chunks, seed: 1, players: 1, mode: 'endless' });
  const stuckX = s.state.chars[0].x;
  for (let t = 0; t < 400 && !s.isOver(); t++) { s.step(0); if (s.state.chars[0].alive) s.state.chars[0].x = stuckX; }
  assert.equal(s.state.chars[0].death, sim.DEATH_CAUGHT);
  assert.ok(s.isOver());
});

test('同機模式：剩 1 人存活即結束並得分；全滅同 tick 為平手', async () => {
  const sim = await loadSim();
  const s = sim.createSim({ config, chunks, seed: 8, players: 3, mode: 'local' });
  s.state.chars[0].alive = 0; s.state.chars[0].deathTick = 1;
  s.state.chars[2].alive = 0; s.state.chars[2].deathTick = 1;
  s.step(0);
  assert.ok(s.isOver());
  const res = s.result();
  assert.equal(res.winner, 1);
  assert.equal(res.draw, false);
  assert.equal(res.ranking[0], 1);

  const d = sim.createSim({ config, chunks, seed: 8, players: 2, mode: 'local' });
  // 兩人都放到出界的位置，同一 tick 死亡
  for (const c of d.state.chars) c.y = 10 ** 7;
  d.step(0);
  assert.ok(d.isOver());
  assert.equal(d.result().winner, -1);
  assert.equal(d.result().draw, true);
});

test('起跑：同機偶數號在地板、奇數號在天花板；追擊線在領先者後方 leadOffset', async () => {
  const sim = await loadSim();
  const s = sim.createSim({ config, chunks, seed: 8, players: 4, mode: 'local' });
  const [a, b, c, d] = s.state.chars;
  assert.equal(a.g, 1); assert.equal(b.g, -1); assert.equal(c.g, 1); assert.equal(d.g, -1);
  assert.equal(a.x, b.x);
  for (let t = 0; t < 30; t++) s.step(0);
  assert.equal(s.state.chaseX, a.x - config.modes.local.leadOffset);
});

test('核心純度：sim/ 原始碼不使用 Math.random、Date.now、三角/指數函式、DOM', () => {
  const banned = /Math\.(random|sin|cos|tan|asin|acos|atan|atan2|pow|exp|expm1|log|log2|log10|cbrt|hypot)\b|Date\.now|new Date|performance\.|\bwindow\b|\bdocument\b|\*\*|require\(/;
  const files = fs.readdirSync(SIM_DIR).filter(f => f.endsWith('.mjs'));
  assert.ok(files.length >= 5);
  for (const f of files) {
    const code = fs.readFileSync(path.join(SIM_DIR, f), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    const m = code.match(banned);
    assert.equal(m, null, `${f} 使用了 ${m && m[0]}`);
    // 只能 import 同資料夾的檔案（零依賴）
    for (const imp of code.matchAll(/from\s+'([^']+)'/g)) assert.match(imp[1], /^\.\/[a-z]+\.mjs$/, `${f} import ${imp[1]}`);
  }
});
