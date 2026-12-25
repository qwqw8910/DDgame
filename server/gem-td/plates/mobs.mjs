// 蟲子：排隊出場、走迷宮、咬蛋糕
import { MOBS, SPAWN_GAP, waveOf, hpOf } from './config.mjs';
import { idx, nextCell } from './grid.mjs';
import { emit, rand } from './state.mjs';

/** 把這一波的蟲子混排成出場順序，女王蟻排在後面 */
export function queueWave(S) {
  const groups = waveOf(S.wave, S.map);
  S.queue = groups.flatMap(([type, n]) => Array.from({ length: n }, (_, i) => ({ type, order: (i + 0.5) / n + (MOBS[type].boss ? 0.6 : 0) })))
    .sort((a, b) => a.order - b.order).map(o => o.type);
  S.spawnAt = S.time + 0.35;
  return groups;
}

export function spawn(S) {
  const type = S.queue.shift(), def = MOBS[type], { start, enter } = S.map;
  const base = hpOf(S.wave, S.map), hp = base * def.hp, x = start.x - enter[0], y = start.y - enter[1];
  S.mobs.push({
    id: S.nextId++, type, hp, maxHp: hp, armor: (def.armor ?? 0) * base, flying: !!def.flying, boss: !!def.boss, coin: def.coin, bite: def.bite,
    // (cx, cy) → (nx, ny) 走到 t 成；left = 離蛋糕還有幾步
    x, y, cx: x, cy: y, nx: start.x, ny: start.y, dir: enter, t: 0, left: 99, slowUntil: 0, slow: 0, wob: rand(S) * 6,
  });
  S.spawnAt = S.time + SPAWN_GAP[type] / S.map.mobs;
}

export function moveMob(S, m, dt) {
  if (S.time < S.freezeUntil) return;
  const { cake, enter } = S.map;
  let step = MOBS[m.type].speed * (S.time < m.slowUntil ? 1 - m.slow * (m.boss ? 0.5 : 1) : 1) * dt;
  if (m.flying) { // 飛的不走迷宮，直線飛向蛋糕
    m.x += enter[0] * step;
    m.y += enter[1] * step;
    m.left = (cake.x - m.x) * enter[0] + (cake.y - m.y) * enter[1];
    if (m.left <= 0) bite(S, m);
    return;
  }
  while (step > 0) {
    const need = 1 - m.t;
    if (step < need) { m.t += step; break; }
    step -= need;
    m.t = 0;
    m.cx = m.nx; m.cy = m.ny;
    if (m.cx === cake.x && m.cy === cake.y) { m.x = m.cx; m.y = m.cy; bite(S, m); return; }
    [m.nx, m.ny, m.dir] = nextCell(S.map, S.dist, m.cx, m.cy, m.dir);
  }
  m.x = m.cx + (m.nx - m.cx) * m.t;
  m.y = m.cy + (m.ny - m.cy) * m.t;
  m.left = S.dist[idx(S.map, m.nx, m.ny)] + 1 - m.t;
}

function bite(S, m) {
  const left = m.hp / m.maxHp;
  m.dead = true;
  S.lives = Math.max(0, S.lives - m.bite);
  S.combo = 0;
  emit(S, 'bite', { n: m.bite, boss: m.boss });
  if (S.lives > 0) return;
  S.over = 'lose';
  S.stats.killer = { type: m.type, left };
  emit(S, 'over', { win: false });
}
