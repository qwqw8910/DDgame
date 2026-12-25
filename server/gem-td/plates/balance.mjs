// 擺盤模式的平衡模擬。調整 config.mjs 後重跑，不是正式數據。
// 用法（在 server/ 執行）：node gem-td/plates/balance.mjs [每組局數] [只跑哪張桌子 s|m|l]
// 機器人代表亂放、普通、會玩的人；另外兩種極端策略用來確認「合成」與「蓋路」缺一不可
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import * as G from './index.mjs';

const EVEN = { merge: 1, maze: 1 };
export const BOTS = [
  ['亂放', 0, EVEN], ['普通', 0.5, EVEN], ['會玩', 1, EVEN],
  ['只合成', 1, { merge: 9, maze: 0 }], ['只蓋路', 1, { merge: 0.05, maze: 2 }],
];

function options(S, rng) {
  const out = [], { cols, rows } = S.map, dense = 63 / (cols * rows); // 大桌只抽一部分位置來看，速度才夠
  S.plates.forEach((p, i) => {
    for (let r = 0; r < 4; r++) {
      const plate = { ...p, cells: p.cells.map(c => [...c]) };
      for (let n = 0; n < r; n++) G.rotate(plate);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        if (dense < 1 && !S.towers.some(t => t.x === x && t.y === y) && rng() > dense) continue;
        const c = G.check(S, plate, x, y);
        if (c.ok) out.push({ i, r, x, y, c, plate });
      }
      if (p.cells.length === 1) break;
    }
  });
  return out;
}
// 分數 = 路線變長 + 塔打得到多少路 + 合成；skill 0~1 決定看得多準
function score(S, o, route, skill, plan, rng) {
  const k = G.KINDS[o.plate.kind], noise = (1 - skill) * 14 * rng();
  if (o.c.merge) return (o.c.merge.level >= G.MAX_LEVEL ? 6 : 10 + o.plate.level * 3) * plan.merge + noise;
  const reach = (o.c.route ?? route).filter(([x, y]) => Math.hypot(x - o.x, y - o.y) <= k.range).length;
  const near = S.towers.filter(t => Math.max(Math.abs(t.x - o.x), Math.abs(t.y - o.y)) <= 1).length;
  return (o.c.gain ?? 0) * 3 * skill * plan.maze + (k.dmg ? reach * 0.9 : near * 4) + noise;
}
function pickCard(S, skill, rng) {
  const own = id => G.CARDS[id].kind && S.towers.some(t => t.kind === G.CARDS[id].kind && t.level >= 2);
  const best = skill > 0.3 ? S.offer.find(id => own(id) && !S.cards[id]) ?? S.offer.find(id => S.lives <= 4 && id === 'cream') : null;
  return best ?? S.offer[Math.floor(rng() * S.offer.length)];
}
/** 讓機器人打完一局，回傳最後的狀態。think = 每盤想幾秒 */
export function play(seed, skill, plan = EVEN, { map = 's', wide = false, unlocked = 5, think = 2 } = {}) {
  const S = G.create({ map, wide, seed, unlocked }), rng = G.makeRng(seed * 7 + 1), DT = 0.05;
  for (let clock = 0, idle = 0; !S.over && clock < 4000; clock += DT) {
    if (S.offer) G.takeCard(S, pickCard(S, skill, rng));
    if (skill > 0.3 && S.mobs.some(m => m.left < 4)) G.skill(S);
    const calm = !S.mobs.length || (skill > 0.8 && S.mobs.length < 4 && S.lives > 5);
    if (G.canPlace(S) && calm && (idle += DT) > think) {
      idle = 0;
      const route = G.currentRoute(S);
      const best = options(S, rng).map(o => ({ ...o, s: score(S, o, route, skill, plan, rng) })).sort((a, b) => b.s - a.s)[0];
      if (!best) G.snack(S, 0);
      else { for (let n = 0; n < best.r; n++) G.rotate(S.plates[best.i]); G.place(S, best.i, best.x, best.y); }
    }
    G.step(S, DT);
    S.events.length = 0;
  }
  return S;
}

// ── 命令列：分給多個子程序跑 ─────────────────────────────
const self = fileURLToPath(import.meta.url);
if (process.argv[2] === '--worker') {
  process.on('message', ([map, bot, seed]) => {
    const S = play(seed, BOTS[bot][1], BOTS[bot][2], { map, wide: seed % 2 === 1 });
    process.send({ key: map + bot, win: S.over === 'win', wave: S.wave, time: S.time, path: G.pathLen(S), merges: S.stats.merges, evolves: S.stats.evolves });
  });
} else if (process.argv[1] === self) {
  const n = Number(process.argv[2]) || 40, maps = process.argv[3] ? [process.argv[3]] : Object.keys(G.MAPS);
  const jobs = [...maps].reverse().flatMap(m => BOTS.flatMap((_, b) => Array.from({ length: n }, (_, i) => [m, b, i + 1])));
  const done = {};
  let left = jobs.length;
  const report = () => maps.forEach(m => BOTS.forEach(([name], b) => {
    const runs = done[m + b], avg = f => runs.reduce((a, r) => a + f(r), 0) / n, waves = runs.map(r => r.wave).sort((x, y) => x - y);
    console.log(`${G.MAPS[m].name} ${name}  通關 ${Math.round(avg(r => r.win) * 100)}%  波數中位 ${waves[n >> 1]}（${waves[0]}～${waves[n - 1]}）  ${(avg(r => r.time) / 60).toFixed(1)} 分  路長 ${avg(r => r.path).toFixed(0)}  合成 ${avg(r => r.merges).toFixed(0)}  變身 ${avg(r => r.evolves).toFixed(0)}`);
  }));
  for (let k = 0; k < Math.max(1, availableParallelism() - 3); k++) {
    const w = fork(self, ['--worker']);
    const next = () => { const job = jobs.shift(); if (job) w.send(job); else w.disconnect(); };
    w.on('message', (r) => { (done[r.key] ??= []).push(r); if (!--left) report(); next(); });
    next();
  }
}
