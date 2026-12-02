'use strict';

// ================================================================
//  步步為營（quoridor）— 純遊戲邏輯（不碰 socket / DB / 計時器，方便單元測試）
//
//  規格：docs/quoridor-spec.md
//  - 9×9 格，棋子走到對面邊緣獲勝；每回合二選一：移動一格（含跳棋）或放一片擋板
//  - 擋板不可重疊／交叉，且不可把任何一位玩家的路完全堵死（BFS，忽略棋子）
//  - 內部以 N 人設計（2 或 4 人）；v1 前端只開放 2 人，4 人規則與測試已備妥
//  - 函式直接修改傳入的 game；違規丟 GameError
//
//  座標（前後端共用）：
//    格子 (r,c)  r,c ∈ [0,8]，編號 = r*9 + c
//    擋板 { r, c, o }  o = 'h' | 'v'，r,c ∈ [0,7]（擋板左上交點）
//      'h'：擋在 (r,c)-(r+1,c) 與 (r,c+1)-(r+1,c+1) 之間（隔開上下）
//      'v'：擋在 (r,c)-(r,c+1) 與 (r+1,c)-(r+1,c+1) 之間（隔開左右）
//    hWalls / vWalls：長度 64，索引 r*8+c，值 = 放板的座位（-1 = 沒有）
// ================================================================

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

const PLAYER_COUNTS = [2, 4];
const MODES = ['classic']; // 'hill'（山丘之王）為 v2，先預留欄位
const DEFAULT_OPTIONS = { players: 2, mode: 'classic' };

const N = 9;  // 格子邊長
const W = 8;  // 擋板交點邊長
const WALLS_BY_PLAYERS = { 2: 10, 4: 5 };

// 座位 0/1/2/3 的起點與目標邊：下、上、左、右
const SEAT_DEFS = [
  { start: { r: 8, c: 4 }, goal: 'top' },
  { start: { r: 0, c: 4 }, goal: 'bottom' },
  { start: { r: 4, c: 0 }, goal: 'right' },
  { start: { r: 4, c: 8 }, goal: 'left' },
];
// 回合順序：2 人 0→1；4 人順時針 下(0)→左(2)→上(1)→右(3)
const TURN_ORDERS = { 2: [0, 1], 4: [0, 2, 1, 3] };

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function resolveOptions(raw = {}) {
  const players = Number(raw.players);
  return {
    players: PLAYER_COUNTS.includes(players) ? players : DEFAULT_OPTIONS.players,
    mode: MODES.includes(raw.mode) ? raw.mode : DEFAULT_OPTIONS.mode,
  };
}

// ── 幾何 ─────────────────────────────────────────────────────
const cellIndex = (r, c) => r * N + c;
const cellOf = idx => ({ r: Math.floor(idx / N), c: idx % N });
const wallIndex = (r, c) => r * W + c;
const inBoard = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
const turnOrder = n => TURN_ORDERS[n] ?? TURN_ORDERS[2];

function atGoal(side, r, c) {
  if (side === 'top') return r === 0;
  if (side === 'bottom') return r === N - 1;
  if (side === 'left') return c === 0;
  return c === N - 1;
}

const hAt = (g, r, c) => r >= 0 && r < W && c >= 0 && c < W && g.hWalls[wallIndex(r, c)] !== -1;
const vAt = (g, r, c) => r >= 0 && r < W && c >= 0 && c < W && g.vWalls[wallIndex(r, c)] !== -1;

// 相鄰兩格之間是否被擋（含出界）。合法移動、跳棋、BFS 共用
function blocked(g, r1, c1, r2, c2) {
  if (!inBoard(r2, c2)) return true;
  if (c1 === c2) {
    const r = Math.min(r1, r2);
    return hAt(g, r, c1) || hAt(g, r, c1 - 1);
  }
  const c = Math.min(c1, c2);
  return vAt(g, r1, c) || vAt(g, r1 - 1, c);
}

// ── 路徑 ─────────────────────────────────────────────────────
// 從座位目前的位置走到目標邊的最短步數（只看擋板與邊界，忽略所有棋子）；走不到回 -1
function shortestDist(g, seat) {
  const p = g.pawns[seat];
  if (!p) return -1;
  const goal = g.goals[seat];
  const dist = new Int16Array(N * N).fill(-1);
  const queue = [cellIndex(p.r, p.c)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const r = Math.floor(cur / N);
    const c = cur % N;
    if (atGoal(goal, r, c)) return dist[cur];
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (blocked(g, r, c, nr, nc)) continue;
      const ni = cellIndex(nr, nc);
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return -1;
}

// ── 移動 ─────────────────────────────────────────────────────
function occupiedBy(g, r, c) {
  for (let s = 0; s < g.pawns.length; s++) {
    const p = g.pawns[s];
    if (p && p.r === r && p.c === c) return s;
  }
  return -1;
}

// 座位目前所有合法落點（格子編號）。對手在前：直跳；直跳不可（擋板／邊界／後方還是棋子）→ 改跳對手左右側
function legalMoves(g, seat) {
  const p = g.pawns[seat];
  if (!p || !g.active[seat]) return [];
  const out = [];
  for (const [dr, dc] of DIRS) {
    const nr = p.r + dr;
    const nc = p.c + dc;
    if (blocked(g, p.r, p.c, nr, nc)) continue;
    if (occupiedBy(g, nr, nc) === -1) { out.push(cellIndex(nr, nc)); continue; }

    const jr = nr + dr;
    const jc = nc + dc;
    if (!blocked(g, nr, nc, jr, jc) && occupiedBy(g, jr, jc) === -1) {
      out.push(cellIndex(jr, jc));
      continue;
    }
    // 側跳：與前進方向垂直的兩個格子
    for (const [sr, sc] of dr === 0 ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]]) {
      const tr = nr + sr;
      const tc = nc + sc;
      if (!blocked(g, nr, nc, tr, tc) && occupiedBy(g, tr, tc) === -1) out.push(cellIndex(tr, tc));
    }
  }
  return out;
}

// ── 擋板 ─────────────────────────────────────────────────────
// 回傳 null＝可放；否則 { code, message }。不修改 game（暫放後會還原）
function checkWall(g, seat, wall) {
  const { r, c, o } = wall ?? {};
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= W || c < 0 || c >= W || (o !== 'h' && o !== 'v')) {
    return { code: 'BAD_WALL', message: '無效的擋板位置' };
  }
  if (g.wallsLeft[seat] <= 0) return { code: 'NO_WALLS_LEFT', message: '你的擋板已經用完了' };

  const overlap = o === 'h'
    ? hAt(g, r, c) || vAt(g, r, c) || hAt(g, r, c - 1) || hAt(g, r, c + 1)
    : vAt(g, r, c) || hAt(g, r, c) || vAt(g, r - 1, c) || vAt(g, r + 1, c);
  if (overlap) return { code: 'WALL_OVERLAP', message: '這裡已經有擋板了' };

  // 暫放後，每位還在場的玩家都必須仍有路可走
  const arr = o === 'h' ? g.hWalls : g.vWalls;
  const i = wallIndex(r, c);
  arr[i] = seat;
  const sealed = g.active.some((on, s) => on && shortestDist(g, s) === -1);
  arr[i] = -1;
  if (sealed) return { code: 'WALL_BLOCKS_PATH', message: '不能把任何一位玩家的路完全堵死' };
  return null;
}

const canPlaceWall = (g, seat, wall) => checkWall(g, seat, wall) === null;

function hasLegalWall(g, seat) {
  if (g.wallsLeft[seat] <= 0) return false;
  for (const o of ['h', 'v']) {
    for (let r = 0; r < W; r++) for (let c = 0; c < W; c++) if (canPlaceWall(g, seat, { r, c, o })) return true;
  }
  return false;
}

// ── 狀態 ─────────────────────────────────────────────────────
function createGame() {
  return {
    phase: 'waiting', // waiting | playing | finished
    options: { ...DEFAULT_OPTIONS },
    players: [],      // 座位順序：座位 i 的 playerId
    turn: 0,          // 輪到哪個座位
    pawns: [],        // 每座位 { r, c }；退場者為 null
    goals: [],        // 每座位的目標邊 'top' | 'bottom' | 'left' | 'right'
    wallsLeft: [],
    active: [],       // 是否仍在場（4 人局投降／離開後為 false）
    hWalls: Array(W * W).fill(-1),
    vWalls: Array(W * W).fill(-1),
    moveCount: 0,
    last: null,       // { type:'move', seat, from, to, jumped, passed? } | { type:'wall', seat, wall, passed? }
    winner: null,     // 座位 | null（只有 stalemate 才會結束而沒有贏家）
    endReason: null,  // 'goal' | 'resign' | 'leave' | 'stalemate'
    nextFirst: 0,     // 下一局的先手偏移（每局 +1 輪轉）
    startSeq: 0,      // 第幾局，前端用來重置動畫
  };
}

function resetGame(game) {
  const { options, nextFirst, startSeq } = game;
  Object.assign(game, createGame(), { options, nextFirst, startSeq });
}

function startGame(game, playerIds) {
  if (game.phase === 'playing') throw new GameError('BAD_PHASE', '遊戲已經開始了');
  const n = game.options.players;
  if (playerIds.length !== n) throw new GameError('NEED_PLAYERS', `需要剛好 ${n} 位玩家才能開始`);

  // 先手輪轉：座位 0 永遠在下方、先走；每局把名單往後轉一位
  const shift = (game.nextFirst ?? 0) % n;
  game.players = [...playerIds.slice(shift), ...playerIds.slice(0, shift)];
  game.nextFirst = (shift + 1) % n;

  const defs = SEAT_DEFS.slice(0, n);
  game.phase = 'playing';
  game.turn = 0;
  game.pawns = defs.map(d => ({ ...d.start }));
  game.goals = defs.map(d => d.goal);
  game.wallsLeft = defs.map(() => WALLS_BY_PLAYERS[n]);
  game.active = defs.map(() => true);
  game.hWalls = Array(W * W).fill(-1);
  game.vWalls = Array(W * W).fill(-1);
  game.moveCount = 0;
  game.last = null;
  game.winner = null;
  game.endReason = null;
  game.startSeq += 1;
}

const seatOf = (game, playerId) => game.players.indexOf(playerId);

function finish(game, winner, reason) {
  game.phase = 'finished';
  game.winner = winner;
  game.endReason = reason;
}

// 這個座位現在能不能行動（能走子，或還有能放的擋板）
const canAct = (g, seat) => legalMoves(g, seat).length > 0 || hasLegalWall(g, seat);

// 換下一位在場玩家；沒有任何行動可選的人自動跳過（記在 last.passed）
function advanceTurn(game, from) {
  const order = turnOrder(game.players.length);
  const passed = [];
  let i = order.indexOf(from);
  for (let k = 0; k < order.length; k++) {
    i = (i + 1) % order.length;
    const seat = order[i];
    if (!game.active[seat]) continue;
    if (canAct(game, seat)) {
      game.turn = seat;
      if (passed.length && game.last) game.last.passed = passed;
      return;
    }
    passed.push(seat);
  }
  finish(game, null, 'stalemate'); // 所有人都動彈不得（理論上極罕見）
}

function assertTurn(game, playerId) {
  if (game.phase !== 'playing') throw new GameError('BAD_PHASE', '遊戲尚未開始或已結束');
  const seat = seatOf(game, playerId);
  if (seat < 0) throw new GameError('NOT_PLAYER', '你不是這局的玩家');
  if (seat !== game.turn) throw new GameError('NOT_YOUR_TURN', '還沒輪到你');
  return seat;
}

function movePawn(game, playerId, to) {
  const seat = assertTurn(game, playerId);
  if (!Number.isInteger(to) || !legalMoves(game, seat).includes(to)) {
    throw new GameError('ILLEGAL_MOVE', '不能走到那一格');
  }
  const from = game.pawns[seat];
  const dest = cellOf(to);
  const jumped = Math.abs(dest.r - from.r) + Math.abs(dest.c - from.c) !== 1;
  game.pawns[seat] = dest;
  game.moveCount += 1;
  game.last = { type: 'move', seat, from: cellIndex(from.r, from.c), to, jumped };

  if (atGoal(game.goals[seat], dest.r, dest.c)) finish(game, seat, 'goal');
  else advanceTurn(game, seat);
  return { jumped, finished: game.phase === 'finished' };
}

function placeWall(game, playerId, wall) {
  const seat = assertTurn(game, playerId);
  const bad = checkWall(game, seat, wall);
  if (bad) throw new GameError(bad.code, bad.message);

  const { r, c, o } = wall;
  (o === 'h' ? game.hWalls : game.vWalls)[wallIndex(r, c)] = seat;
  game.wallsLeft[seat] -= 1;
  game.moveCount += 1;
  game.last = { type: 'wall', seat, wall: { r, c, o } };
  advanceTurn(game, seat);
}

// 投降或中途離開。2 人局：對手獲勝。4 人局：棋子退場、擋板保留，剩 1 人時該人獲勝
function forfeit(game, playerId, reason = 'resign') {
  if (game.phase !== 'playing') return false;
  const seat = seatOf(game, playerId);
  if (seat < 0 || !game.active[seat]) return false;

  game.active[seat] = false;
  game.pawns[seat] = null;
  const left = game.active.map((on, s) => (on ? s : -1)).filter(s => s >= 0);
  if (left.length === 1) {
    finish(game, left[0], reason);
  } else {
    game.last = { type: 'out', seat }; // 退場標記（擋板保留在盤上）
    if (game.turn === seat) advanceTurn(game, seat);
  }
  return true;
}

function buildView(game, viewerId) {
  const mySeat = viewerId ? seatOf(game, viewerId) : -1;
  const playing = game.phase === 'playing';
  return {
    phase: game.phase,
    options: game.options,
    players: game.players,
    mySeat,
    turn: game.turn,
    pawns: game.pawns,
    wallsLeft: game.wallsLeft,
    active: game.active,
    hWalls: game.hWalls,
    vWalls: game.vWalls,
    goals: game.goals,
    // 前端不重寫跳棋規則：只在輪到自己時下發合法落點
    legalMoves: playing && mySeat >= 0 && mySeat === game.turn ? legalMoves(game, mySeat) : [],
    dist: game.pawns.map((_, s) => (game.active[s] ? shortestDist(game, s) : -1)),
    moveCount: game.moveCount,
    last: game.last,
    winner: game.winner,
    endReason: game.endReason,
    startSeq: game.startSeq,
  };
}

module.exports = {
  GameError, MIN_PLAYERS, MAX_PLAYERS, PLAYER_COUNTS, MODES, DEFAULT_OPTIONS, WALLS_BY_PLAYERS, N, W,
  SEAT_DEFS, TURN_ORDERS,
  resolveOptions, cellIndex, cellOf, wallIndex, atGoal, blocked, shortestDist,
  legalMoves, checkWall, canPlaceWall, hasLegalWall,
  createGame, resetGame, startGame, movePawn, placeWall, forfeit, buildView,
};
