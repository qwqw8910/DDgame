// 盤子：發三盤、轉方向、檢查放不放得下
import { KINDS, SHAPES, lv2Chance } from './config.mjs';
import { flow, idx, inside, routeFrom, currentRoute, pathLen } from './grid.mjs';
import { has, makeRng, pickWeighted } from './state.mjs';

// 盤子有自己的亂數（種子＋第幾次發盤＋第幾次重抽），不受戰鬥中的爆擊影響
export function dealPlates(S) {
  const rng = makeRng(S.seed * 131 + S.deals * 7919 + S.dealRolls * 104729);
  const n = has(S, 'tray') ? 4 : 3, plates = [];
  for (let i = 0; i < n; i++) {
    const pool = Object.keys(KINDS).filter(k => !plates.some(p => p.kind === k) && !(k === 'O' && S.deals < 2)); // 前兩手不給輔助塔
    plates.push({ kind: pool[Math.floor(rng() * pool.length)], level: rng() < lv2Chance(S.wave) ? 2 : 1, cells: pickWeighted(rng, SHAPES).cells.map(c => [...c]) });
  }
  // 保底：第三手起，至少有一盤是場上已有的甜點，永遠有「可以合成」的期待
  const owned = [...new Set(S.towers.map(t => t.kind))];
  if (!S.fair && S.deals >= 2 && owned.length && !plates.some(p => owned.includes(p.kind))) {
    plates[Math.floor(rng() * n)].kind = owned[Math.floor(rng() * owned.length)];
  }
  S.plates = plates;
}

/** 以甜點格為中心轉 90 度 */
export function rotate(plate) {
  const [ox, oy] = plate.cells[0];
  plate.cells = plate.cells.map(([x, y]) => [-(y - oy), x - ox]);
}
/** 甜點放在 (x, y) 時，整盤佔的格子（第一格是甜點） */
export const cellsAt = (plate, x, y) => plate.cells.map(([cx, cy]) => [x + cx - plate.cells[0][0], y + cy - plate.cells[0][1]]);

/** 放得下嗎？回傳 { ok, merge, reason, gain, route }，畫面拿來畫預覽；merge = 可以疊的那座塔 */
export function check(S, plate, x, y) {
  const { map } = S, { start, cake } = map;
  if (!inside(map, x, y)) return { ok: false, reason: '' };
  const on = S.towers.find(t => t.x === x && t.y === y);
  if (on) return on.kind === plate.kind ? { ok: true, merge: on } : { ok: false, reason: '不同款不能疊' };
  const cells = cellsAt(plate, x, y);
  const taken = ([a, b]) => !inside(map, a, b) || S.grid[idx(map, a, b)] || (a === start.x && b === start.y) || (a === cake.x && b === cake.y);
  if (cells.some(taken)) return { ok: false, reason: '這裡放不下' };

  // 沒碰到目前路線、桌上也沒有走路的蟲：路線一定不變，不用重算
  const now = currentRoute(S), walkers = S.mobs.filter(m => !m.flying);
  if (!walkers.length && !cells.some(([a, b]) => now.some(p => p[0] === a && p[1] === b))) return { ok: true, gain: 0, route: now };

  const grid = S.grid.slice();
  for (const [a, b] of cells) grid[idx(map, a, b)] = 1;
  const d = flow(map, grid), len = d[idx(map, start.x, start.y)];
  if (len < 0) return { ok: false, reason: '不能把路封死' };
  for (const m of walkers) {
    if (grid[idx(map, m.nx, m.ny)] || (inside(map, m.cx, m.cy) && grid[idx(map, m.cx, m.cy)])) return { ok: false, reason: '蟲子正在這裡' };
    if (d[idx(map, m.nx, m.ny)] < 0) return { ok: false, reason: '會困住蟲子' };
  }
  return { ok: true, gain: len - pathLen(S), route: routeFrom(map, d) };
}
