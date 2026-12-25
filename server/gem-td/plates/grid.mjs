// 桌子與路線。格子內容：0 = 空的、WALL = 餅乾、其他 = 那座塔的 id
export const WALL = -1;
export const DIRS = [[0, 1], [1, 0], [-1, 0], [0, -1]];

/** 直向：蟻窩在上、蛋糕在下；橫向把欄列對調：蟻窩在左、蛋糕在右 */
export function makeMap(def, id, wide) {
  const cols = wide ? def.rows : def.cols, rows = wide ? def.cols : def.rows, mid = (def.cols - 1) / 2;
  return {
    ...def, id, wide, cols, rows,
    start: wide ? { x: 0, y: mid } : { x: mid, y: 0 },
    cake: wide ? { x: cols - 1, y: mid } : { x: mid, y: rows - 1 },
    enter: wide ? [1, 0] : [0, 1], // 蟲子進場的方向
  };
}
export const idx = (map, x, y) => y * map.cols + x;
export const inside = (map, x, y) => x >= 0 && y >= 0 && x < map.cols && y < map.rows;
/** 兩點距離在 r 以內（不用 Math.hypot：各瀏覽器的末位可能不同） */
export const within = (ax, ay, bx, by, r) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by) <= r * r;

/** 每格到蛋糕的步數；牆與塔不能走，走不到的是 -1 */
export function flow(map, grid) {
  const d = new Array(map.cols * map.rows).fill(-1);
  const q = [[map.cake.x, map.cake.y]];
  d[idx(map, map.cake.x, map.cake.y)] = 0;
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i], next = d[idx(map, x, y)] + 1;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inside(map, nx, ny)) continue;
      const k = idx(map, nx, ny);
      if (!grid[k] && d[k] < 0) { d[k] = next; q.push([nx, ny]); }
    }
  }
  return d;
}

/** 下一步：步數最少的鄰格，同分時優先直走，路線才不會抖 */
export function nextCell(map, d, x, y, dir) {
  let best = null, bestScore = Infinity;
  for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy;
    if (!inside(map, nx, ny)) continue;
    const steps = d[idx(map, nx, ny)];
    if (steps < 0) continue;
    const score = steps - (dir && dir[0] === dx && dir[1] === dy ? 0.5 : 0);
    if (score < bestScore) { bestScore = score; best = [nx, ny, [dx, dy]]; }
  }
  return best;
}

/** 從蟻窩走到蛋糕會經過的格子 */
export function routeFrom(map, d) {
  let { x, y } = map.start, dir = map.enter;
  const out = [[x, y]];
  while (d[idx(map, x, y)] > 0) { [x, y, dir] = nextCell(map, d, x, y, dir); out.push([x, y]); }
  return out;
}
/** 目前路線有幾步 */
export const pathLen = S => S.dist[idx(S.map, S.map.start.x, S.map.start.y)];
export const currentRoute = S => (S.route ??= routeFrom(S.map, S.dist));
/** 牆或塔變動後呼叫 */
export function reroute(S) { S.dist = flow(S.map, S.grid); S.route = null; S.dirty = true; }
