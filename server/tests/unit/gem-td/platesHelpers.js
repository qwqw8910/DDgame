'use strict';

// 擺盤模式測試共用：載入 ESM 規則、快速推進時間
const load = () => import('../../../gem-td/plates/index.mjs');

/** 推進到這一波打完（或結束）；選卡時拿第 card 張 */
function runWave(G, S, { card = 0, dt = 0.05, max = 20000 } = {}) {
  for (let i = 0; i < max && !S.over && (S.queue.length || S.mobs.length || S.offer); i++) {
    if (S.offer) G.takeCard(S, S.offer[card] ?? S.offer[0]);
    G.step(S, dt);
  }
}
/** 依序找第一個放得下的位置；fromEnd = 從最後一格往回找 */
function placeAnywhere(G, S, fromEnd = false) {
  const { cols, rows } = S.map, n = cols * rows;
  for (let k = 0; k < n; k++) {
    const j = fromEnd ? n - 1 - k : k;
    for (let i = 0; i < 3; i++) if (G.place(S, i, j % cols, Math.floor(j / cols)).ok) return true;
  }
  return G.snack(S, 0);
}
/** 直接在桌上放一座塔（不經過盤子） */
function putTower(G, S, kind, x, y, level = 1) {
  const t = { id: S.nextId++, kind, level, plus: 0, x, y, wait: 0, dealt: 0, st: null };
  S.towers.push(t);
  S.grid[G.idx(S.map, x, y)] = t.id;
  S.dirty = true;
  return t;
}

/** 直接擺餅乾牆，並重算路線 */
async function putWalls(G, S, cells) {
  const { reroute } = await import('../../../gem-td/plates/grid.mjs');
  for (const [x, y] of cells) S.grid[G.idx(S.map, x, y)] = G.WALL;
  reroute(S);
}

module.exports = { load, runWave, placeAnywhere, putTower, putWalls };
