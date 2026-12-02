'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../quoridor/gameLogic');

function started(players = 2) {
  const g = L.createGame();
  g.options = L.resolveOptions({ players });
  L.startGame(g, ['A', 'B', 'C', 'D'].slice(0, players));
  return g;
}
const cell = (r, c) => L.cellIndex(r, c);
const put = (g, o, r, c, seat = 0) => { (o === 'h' ? g.hWalls : g.vWalls)[L.wallIndex(r, c)] = seat; };
const place = (g, seat, pos) => { g.pawns[seat] = { r: pos[0], c: pos[1] }; };
const idOf = (g, seat) => g.players[seat];
const codeOf = fn => { try { fn(); } catch (e) { return e.code; } return null; };

// 把一片橫牆與一片直牆放成 2×2 口袋（左上角）：封住 (0,0)(0,1)(1,0)(1,1)
// 先放 v(0,1)；最後一片 h(1,0) 會把口袋裡的人完全封死
function pocketSetup(g) { put(g, 'v', 0, 1); }

test('resolveOptions：只接受 2/4 人與 classic，其餘回預設', () => {
  assert.deepEqual(L.resolveOptions({ players: 4 }), { players: 4, mode: 'classic' });
  assert.deepEqual(L.resolveOptions({ players: 3, mode: 'hill' }), { players: 2, mode: 'classic' });
  assert.deepEqual(L.resolveOptions(), { players: 2, mode: 'classic' });
});

test('初始：2 人起點、目標、擋板數', () => {
  const g = started(2);
  assert.deepEqual(g.pawns, [{ r: 8, c: 4 }, { r: 0, c: 4 }]);
  assert.deepEqual(g.goals, ['top', 'bottom']);
  assert.deepEqual(g.wallsLeft, [10, 10]);
  assert.equal(g.turn, 0);
  assert.equal(g.phase, 'playing');
});

test('初始：4 人起點、目標、擋板數、回合順序順時針（下→左→上→右）', () => {
  const g = started(4);
  assert.deepEqual(g.pawns, [{ r: 8, c: 4 }, { r: 0, c: 4 }, { r: 4, c: 0 }, { r: 4, c: 8 }]);
  assert.deepEqual(g.goals, ['top', 'bottom', 'right', 'left']);
  assert.deepEqual(g.wallsLeft, [5, 5, 5, 5]);
  const seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push(g.turn);
    L.placeWall(g, idOf(g, g.turn), { r: 0, c: i * 2, o: 'h' });
  }
  assert.deepEqual(seen, [0, 2, 1, 3]);
  assert.equal(g.turn, 0);
});

test('startGame：人數不符丟 NEED_PLAYERS；先手每局輪轉', () => {
  const g = L.createGame();
  assert.equal(codeOf(() => L.startGame(g, ['A'])), 'NEED_PLAYERS');
  L.startGame(g, ['A', 'B']);
  assert.deepEqual(g.players, ['A', 'B']);
  assert.equal(codeOf(() => L.startGame(g, ['A', 'B'])), 'BAD_PHASE');
  L.resetGame(g);
  L.startGame(g, ['A', 'B']);
  assert.deepEqual(g.players, ['B', 'A']);
  assert.equal(g.startSeq, 2);
});

test('擋板：重疊、十字交叉、相鄰半片', () => {
  const g = started();
  L.placeWall(g, idOf(g, 0), { r: 3, c: 3, o: 'h' });
  assert.equal(L.checkWall(g, 1, { r: 3, c: 3, o: 'h' }).code, 'WALL_OVERLAP'); // 同位置
  assert.equal(L.checkWall(g, 1, { r: 3, c: 3, o: 'v' }).code, 'WALL_OVERLAP'); // 十字
  assert.equal(L.checkWall(g, 1, { r: 3, c: 2, o: 'h' }).code, 'WALL_OVERLAP'); // 左半片重疊
  assert.equal(L.checkWall(g, 1, { r: 3, c: 4, o: 'h' }).code, 'WALL_OVERLAP'); // 右半片重疊
  assert.equal(L.checkWall(g, 1, { r: 3, c: 5, o: 'h' }), null);                // 隔一格不算重疊
  assert.equal(L.checkWall(g, 1, { r: 4, c: 3, o: 'h' }), null);                // 不同排
  assert.equal(L.checkWall(g, 1, { r: 2, c: 3, o: 'v' }), null);                // 直板上下相鄰不同交點

  put(g, 'v', 5, 5);
  assert.equal(L.checkWall(g, 1, { r: 4, c: 5, o: 'v' }).code, 'WALL_OVERLAP');
  assert.equal(L.checkWall(g, 1, { r: 6, c: 5, o: 'v' }).code, 'WALL_OVERLAP');
  assert.equal(L.checkWall(g, 1, { r: 5, c: 5, o: 'h' }).code, 'WALL_OVERLAP');
  assert.equal(L.checkWall(g, 1, { r: 7, c: 5, o: 'v' }), null);
});

test('擋板：邊界（r,c 最大 7）與格式', () => {
  const g = started();
  assert.equal(L.checkWall(g, 0, { r: 7, c: 7, o: 'h' }), null);
  assert.equal(L.checkWall(g, 0, { r: 7, c: 7, o: 'v' }), null);
  for (const w of [{ r: 8, c: 0, o: 'h' }, { r: 0, c: 8, o: 'v' }, { r: -1, c: 0, o: 'h' }, { r: 0, c: 0, o: 'x' }, { r: 1.5, c: 0, o: 'h' }, null]) {
    assert.equal(L.checkWall(g, 0, w).code, 'BAD_WALL');
  }
});

test('擋板：剩餘數遞減、用完後拒絕、放板後換人', () => {
  const g = started();
  L.placeWall(g, idOf(g, 0), { r: 0, c: 0, o: 'h' });
  assert.equal(g.wallsLeft[0], 9);
  assert.equal(g.turn, 1);
  assert.equal(g.hWalls[L.wallIndex(0, 0)], 0);
  g.turn = 0;
  g.wallsLeft[0] = 0;
  assert.equal(codeOf(() => L.placeWall(g, idOf(g, 0), { r: 5, c: 5, o: 'h' })), 'NO_WALLS_LEFT');
});

test('堵路：口袋最後一片被拒，換個位置或對象已離開則允許', () => {
  const g = started();
  place(g, 1, [0, 0]);
  pocketSetup(g);
  assert.equal(L.checkWall(g, 0, { r: 1, c: 0, o: 'h' }).code, 'WALL_BLOCKS_PATH');
  g.turn = 0;
  assert.equal(codeOf(() => L.placeWall(g, idOf(g, 0), { r: 1, c: 0, o: 'h' })), 'WALL_BLOCKS_PATH');
  assert.equal(g.wallsLeft[0], 10, '被拒不應扣板');
  assert.equal(g.hWalls[L.wallIndex(1, 0)], -1, '暫放後必須還原');
  // 留一個出口的位置可以放
  assert.equal(L.checkWall(g, 0, { r: 1, c: 1, o: 'h' }), null);
  // 對手不在口袋裡時同一位置沒問題
  place(g, 1, [0, 5]);
  assert.equal(L.checkWall(g, 0, { r: 1, c: 0, o: 'h' }), null);
});

test('堵路：整排只剩一個缺口，繞遠路可放，把缺口也封死則拒絕', () => {
  const g = started();
  const before = L.shortestDist(g, 1);
  for (const c of [0, 2, 4, 6]) L.placeWall(g, idOf(g, g.turn), { r: 4, c, o: 'h' });
  assert.ok(L.shortestDist(g, 1) > before, '繞遠路後距離變長');
  assert.ok(L.shortestDist(g, 1) > 0);
  L.placeWall(g, idOf(g, g.turn), { r: 3, c: 7, o: 'h' }); // 仍可由 (4,7)→(4,8) 走缺口
  assert.ok(L.shortestDist(g, 1) > 0);
  g.turn = 0;
  assert.equal(L.checkWall(g, 0, { r: 4, c: 7, o: 'v' }).code, 'WALL_BLOCKS_PATH');
});

test('堵路：BFS 忽略棋子（棋子擋在唯一通道上不算堵死）', () => {
  const g = started();
  place(g, 1, [0, 0]);
  place(g, 0, [1, 0]);
  put(g, 'v', 0, 1);
  put(g, 'h', 1, 1);
  assert.equal(L.shortestDist(g, 1), 8, '(0,0)→(1,0)→...→(8,0)，無視棋子');
  assert.equal(L.checkWall(g, 0, { r: 6, c: 0, o: 'h' }), null);
});

test('堵路：4 人局任何一位被封死都拒絕', () => {
  const g = started(4);
  place(g, 2, [0, 0]); // 座位 2 的目標是右邊
  pocketSetup(g);
  assert.equal(L.checkWall(g, 0, { r: 1, c: 0, o: 'h' }).code, 'WALL_BLOCKS_PATH');
  // 退場的人不用再保證有路
  g.active[2] = false;
  g.pawns[2] = null;
  assert.equal(L.checkWall(g, 0, { r: 1, c: 0, o: 'h' }), null);
});

test('移動：起點只有三個方向；不能斜走；被擋板隔開不能走', () => {
  const g = started();
  assert.deepEqual(L.legalMoves(g, 0).sort((a, b) => a - b), [cell(7, 4), cell(8, 3), cell(8, 5)].sort((a, b) => a - b));
  assert.equal(codeOf(() => L.movePawn(g, idOf(g, 0), cell(7, 3))), 'ILLEGAL_MOVE');

  put(g, 'h', 7, 4); // 擋在 (7,4)-(8,4) 與 (7,5)-(8,5)
  assert.ok(!L.legalMoves(g, 0).includes(cell(7, 4)));
  put(g, 'h', 7, 3, 1); // (7,3) 也蓋住第 4 欄
  const g2 = started();
  put(g2, 'h', 7, 3);
  assert.ok(!L.legalMoves(g2, 0).includes(cell(7, 4)), 'h(7,3) 蓋住第 3、4 欄');
  assert.ok(L.legalMoves(g2, 0).includes(cell(8, 3)));
});

test('移動：movePawn 換人、紀錄 last、檢查輪次與玩家', () => {
  const g = started();
  assert.equal(codeOf(() => L.movePawn(g, idOf(g, 1), cell(1, 4))), 'NOT_YOUR_TURN');
  assert.equal(codeOf(() => L.movePawn(g, 'Z', cell(7, 4))), 'NOT_PLAYER');
  L.movePawn(g, idOf(g, 0), cell(7, 4));
  assert.deepEqual(g.pawns[0], { r: 7, c: 4 });
  assert.equal(g.turn, 1);
  assert.deepEqual(g.last, { type: 'move', seat: 0, from: cell(8, 4), to: cell(7, 4), jumped: false });
  assert.equal(g.moveCount, 1);
});

test('跳棋：直跳', () => {
  const g = started();
  place(g, 0, [4, 4]);
  place(g, 1, [3, 4]);
  const m = L.legalMoves(g, 0);
  assert.ok(m.includes(cell(2, 4)));
  assert.ok(!m.includes(cell(3, 4)), '不能走進對手格');
  assert.ok(!m.includes(cell(3, 3)) && !m.includes(cell(3, 5)), '能直跳時不能側跳');
  L.movePawn(g, idOf(g, 0), cell(2, 4));
  assert.equal(g.last.jumped, true);
});

test('跳棋：後方有擋板 → 改側跳', () => {
  const g = started();
  place(g, 0, [4, 4]);
  place(g, 1, [3, 4]);
  put(g, 'h', 2, 3, 1); // 擋在 (2,3)(2,4) 與 (3,3)(3,4) 之間
  const m = L.legalMoves(g, 0);
  assert.ok(!m.includes(cell(2, 4)));
  assert.ok(m.includes(cell(3, 3)) && m.includes(cell(3, 5)));
  assert.ok(!m.includes(cell(3, 4)));
});

test('跳棋：後方是邊界 → 改側跳', () => {
  const g = started();
  place(g, 0, [1, 4]);
  place(g, 1, [0, 4]);
  const m = L.legalMoves(g, 0);
  assert.ok(m.includes(cell(0, 3)) && m.includes(cell(0, 5)));
  assert.ok(!m.includes(cell(0, 4)));
});

test('跳棋：側落點被擋板擋住就不能去', () => {
  const g = started();
  place(g, 0, [4, 4]);
  place(g, 1, [3, 4]);
  put(g, 'h', 2, 3, 1);    // 後方被擋
  put(g, 'v', 2, 4, 1);    // 擋在 (3,4)|(3,5) 之間
  const m = L.legalMoves(g, 0);
  assert.ok(m.includes(cell(3, 3)));
  assert.ok(!m.includes(cell(3, 5)));
});

test('跳棋（4 人）：後方是第三隻棋子視同被擋、不連跳；側落點有棋子也不能去', () => {
  const g = started(4);
  place(g, 0, [4, 4]);
  place(g, 1, [3, 4]);
  place(g, 2, [2, 4]);
  place(g, 3, [3, 5]);
  const m = L.legalMoves(g, 0);
  assert.ok(!m.includes(cell(1, 4)), '不連跳');
  assert.ok(!m.includes(cell(2, 4)));
  assert.ok(m.includes(cell(3, 3)));
  assert.ok(!m.includes(cell(3, 5)), '側落點被占');
});

test('勝負：走到對面邊緣立刻結束，之後不能再動', () => {
  const g = started();
  place(g, 0, [1, 4]);
  place(g, 1, [5, 0]);
  L.movePawn(g, idOf(g, 0), cell(0, 4));
  assert.equal(g.phase, 'finished');
  assert.equal(g.winner, 0);
  assert.equal(g.endReason, 'goal');
  assert.equal(codeOf(() => L.movePawn(g, idOf(g, 1), cell(1, 4))), 'BAD_PHASE');
  assert.equal(codeOf(() => L.placeWall(g, idOf(g, 1), { r: 0, c: 0, o: 'h' })), 'BAD_PHASE');
});

test('勝負（4 人）：左右座位的目標是對邊', () => {
  const g = started(4);
  place(g, 2, [4, 7]);
  place(g, 3, [2, 8]);
  g.turn = 2;
  L.movePawn(g, idOf(g, 2), cell(4, 8));
  assert.equal(g.winner, 2);

  const h = started(4);
  place(h, 3, [4, 1]);
  place(h, 2, [2, 0]);
  h.turn = 3;
  L.movePawn(h, idOf(h, 3), cell(4, 0));
  assert.equal(h.winner, 3);
});

test('投降／離開（2 人）：對手獲勝', () => {
  const g = started();
  assert.equal(L.forfeit(g, idOf(g, 0), 'resign'), true);
  assert.equal(g.winner, 1);
  assert.equal(g.endReason, 'resign');
  assert.equal(L.forfeit(g, idOf(g, 1)), false, '結束後不能再投降');

  const h = started();
  L.forfeit(h, idOf(h, 1), 'leave');
  assert.equal(h.winner, 0);
  assert.equal(h.endReason, 'leave');
  assert.equal(L.forfeit(h, 'Z'), false);
});

test('投降（4 人）：棋子退場、擋板保留、輪到他時跳過，剩 1 人才結束', () => {
  const g = started(4);
  L.placeWall(g, idOf(g, 0), { r: 3, c: 3, o: 'h' }); // 座位 0 放板 → 輪到座位 2
  assert.equal(g.turn, 2);
  assert.equal(L.forfeit(g, idOf(g, 2), 'resign'), true);
  assert.equal(g.phase, 'playing');
  assert.equal(g.pawns[2], null);
  assert.equal(g.active[2], false);
  assert.equal(g.hWalls[L.wallIndex(3, 3)], 0, '擋板保留在盤上');
  assert.equal(g.turn, 1, '輪到退場者本人時自動換下一位（0→2→1）');
  assert.equal(L.legalMoves(g, 2).length, 0);

  L.placeWall(g, idOf(g, 1), { r: 0, c: 0, o: 'h' });
  assert.equal(g.turn, 3);
  L.placeWall(g, idOf(g, 3), { r: 0, c: 3, o: 'h' });
  assert.equal(g.turn, 0, '3 → 0，座位 2 已不在順序內被跳過');

  L.forfeit(g, idOf(g, 1), 'leave');
  assert.equal(g.phase, 'playing');
  L.forfeit(g, idOf(g, 3), 'leave');
  assert.equal(g.phase, 'finished');
  assert.equal(g.winner, 0);
  assert.equal(g.endReason, 'leave');
});

test('自動跳過：無合法移動且沒擋板的玩家被略過（記在 last.passed）', () => {
  const g = started(4);
  place(g, 2, [0, 0]);
  place(g, 0, [0, 1]);
  place(g, 1, [0, 2]);
  place(g, 3, [8, 8]);
  put(g, 'h', 0, 0, 1);   // 封住 (0,0)(0,1) 向下
  g.wallsLeft[2] = 0;
  assert.equal(L.legalMoves(g, 2).length, 0);
  L.placeWall(g, idOf(g, 0), { r: 6, c: 0, o: 'h' }); // 座位 0 放板 → 本來輪座位 2
  assert.equal(g.turn, 1);
  assert.deepEqual(g.last.passed, [2]);
});

test('自動跳過：有擋板就不跳過（只能放擋板）', () => {
  const g = started(4);
  place(g, 2, [0, 0]);
  place(g, 0, [0, 1]);
  place(g, 1, [0, 2]);
  place(g, 3, [8, 8]);
  put(g, 'h', 0, 0, 1);
  g.wallsLeft[2] = 3;
  L.placeWall(g, idOf(g, 0), { r: 6, c: 0, o: 'h' });
  assert.equal(g.turn, 2);
  assert.equal(g.last.passed, undefined);
});

test('buildView：legalMoves 只在輪到自己時下發；觀戰者看得到盤面但沒有 mySeat', () => {
  const g = started();
  const mine = L.buildView(g, 'A');
  assert.equal(mine.mySeat, 0);
  assert.deepEqual(mine.legalMoves.sort((a, b) => a - b), L.legalMoves(g, 0).sort((a, b) => a - b));
  const opp = L.buildView(g, 'B');
  assert.equal(opp.mySeat, 1);
  assert.deepEqual(opp.legalMoves, []);
  const spec = L.buildView(g, 'Z');
  assert.equal(spec.mySeat, -1);
  assert.deepEqual(spec.legalMoves, []);
  assert.deepEqual(spec.pawns, g.pawns);
  assert.equal(spec.hWalls.length, 64);
  assert.deepEqual(spec.dist, [8, 8]);
  assert.deepEqual(spec.goals, ['top', 'bottom']);
});

// ── 4 人局補強 ────────────────────────────────────────────────

test('4 人回合順序：0→2→1→3 循環；中途一人退場後順序略過他', () => {
  const g = started(4);
  const order = [];
  for (let i = 0; i < 5; i++) { order.push(g.turn); L.placeWall(g, idOf(g, g.turn), { r: i, c: 0, o: 'h' }); }
  assert.deepEqual(order, [0, 2, 1, 3, 0], '下 → 左 → 上 → 右');

  // 座位 1（不是現在輪到的人）退場：順序變成 2 → 3 → 0
  assert.equal(g.turn, 2);
  L.forfeit(g, idOf(g, 1), 'resign');
  assert.equal(g.turn, 2, '退場的不是現在輪到的人，輪次不變');
  const after = [];
  for (let i = 0; i < 3; i++) { after.push(g.turn); L.movePawn(g, idOf(g, g.turn), L.legalMoves(g, g.turn)[0]); }
  assert.deepEqual(after, [2, 3, 0]);
});

test('連續兩人退場：局繼續，輪次一路略過；第三人也退場才結束', () => {
  const g = started(4);
  L.forfeit(g, idOf(g, 2), 'resign');
  assert.equal(g.turn, 0);
  L.forfeit(g, idOf(g, 1), 'leave');
  assert.equal(g.phase, 'playing');
  assert.deepEqual(g.active, [true, false, false, true]);
  L.placeWall(g, idOf(g, 0), { r: 2, c: 2, o: 'h' });
  assert.equal(g.turn, 3, '0 之後直接是 3');
  L.placeWall(g, idOf(g, 3), { r: 5, c: 5, o: 'v' });
  assert.equal(g.turn, 0, '3 之後回到 0');

  // 輪到的人（0）退場 → 立即換下一位在場者；只剩 3 → 3 獲勝
  L.forfeit(g, idOf(g, 0), 'resign');
  assert.equal(g.phase, 'finished');
  assert.equal(g.winner, 3);
  assert.equal(g.endReason, 'resign');
  assert.equal(codeOf(() => L.movePawn(g, idOf(g, 3), 0)), 'BAD_PHASE');
});

test('退場者的擋板仍擋路：影響合法移動與其他人的最短路徑', () => {
  const g = started(4);
  L.placeWall(g, idOf(g, 0), { r: 6, c: 0, o: 'h' }); // 座位 0 的擋板（輪到座位 2）
  g.hWalls[L.wallIndex(7, 3)] = 2;                    // 座位 2 的擋板：擋在 (7,3)(7,4) 與 (8,3)(8,4) 之間
  const before = L.shortestDist(g, 0);
  assert.equal(before, 9, '座位 0 在 (8,4)，正上方被座位 2 的擋板擋住，要繞一格');
  L.forfeit(g, idOf(g, 2), 'resign');
  assert.equal(g.hWalls[L.wallIndex(7, 3)], 2, '退場後擋板仍在');
  assert.equal(L.shortestDist(g, 0), 9);
  assert.ok(!L.legalMoves(g, 0).includes(cell(7, 4)), '正上方依然走不過去');
  assert.equal(L.shortestDist(g, 2), -1, '退場者本人不再有路徑');
});

test('4 人 BFS：左右座位的目標是對邊；擋板只能被繞過，不能把他們封死', () => {
  const g = started(4);
  assert.equal(L.shortestDist(g, 2), 8, '座位 2 從 (4,0) 走到右緣');
  assert.equal(L.shortestDist(g, 3), 8, '座位 3 從 (4,8) 走到左緣');

  // 在第 3、4 欄之間砌牆（列 0–7），只留最底下一列的通道；再用兩片橫板擋住西側通往最底列的路
  put(g, 'v', 0, 3); put(g, 'v', 2, 3); put(g, 'v', 4, 3); put(g, 'v', 6, 3);
  put(g, 'h', 7, 0);
  assert.ok(L.shortestDist(g, 2) > 8, '座位 2 必須繞到通道');
  assert.ok(L.shortestDist(g, 3) > 8);
  // 最後一片會讓西側的座位 2 完全過不去 → 拒絕，即使座位 0、1、3 都還有路
  g.turn = 0;
  const bad = L.checkWall(g, 0, { r: 7, c: 2, o: 'h' });
  assert.equal(bad?.code, 'WALL_BLOCKS_PATH');
  assert.notEqual(L.shortestDist(g, 3), -1, '座位 3 其實還有路，是座位 2 被封死才拒絕');
  // 座位 2 退場後，同一片板就合法了（只驗在場玩家）
  L.forfeit(g, idOf(g, 2), 'resign');
  assert.equal(L.checkWall(g, 0, { r: 7, c: 2, o: 'h' }), null);
});

// 把座位 0（(0,0)）與座位 1（(0,1)）擠進左上角死胡同：互相擋住、各自被擋板圍住，且沒有擋板可放
function stuckCorner(g) {
  place(g, 0, [0, 0]);
  place(g, 1, [0, 1]);
  put(g, 'h', 0, 0, 3);   // (0,0)(0,1) 向下被擋
  put(g, 'v', 0, 1, 3);   // (0,1)(0,2) 之間被擋（跳不過去）
  g.wallsLeft[0] = 0;
  g.wallsLeft[1] = 0;
}

test('退場後仍有人無路：輪到的人自動跳過，記在 last.passed（含 type=out）', () => {
  const g = started(4);
  stuckCorner(g);
  place(g, 3, [4, 8]);
  assert.equal(L.legalMoves(g, 0).length, 0);
  assert.equal(L.legalMoves(g, 1).length, 0);
  g.turn = 2;
  L.forfeit(g, idOf(g, 2), 'leave');         // 輪到的座位 2 退場 → 下一位座位 1 無路可走 → 跳過 → 座位 3
  assert.equal(g.phase, 'playing');
  assert.equal(g.turn, 3);
  assert.equal(g.last.type, 'out');
  assert.deepEqual(g.last.passed, [1]);
});

test('4 人局 stalemate：所有在場者都無路可走且沒擋板 → 平手結束', () => {
  const g = started(4);
  stuckCorner(g);
  L.forfeit(g, idOf(g, 3), 'resign');        // 座位 3 先退（非輪到者）
  g.turn = 2;
  L.forfeit(g, idOf(g, 2), 'resign');        // 座位 2 退場 → 只剩被困的 0、1 → 平手
  assert.equal(g.phase, 'finished');
  assert.equal(g.winner, null);
  assert.equal(g.endReason, 'stalemate');
  const v = L.buildView(g, idOf(g, 0));
  assert.equal(v.winner, null);
  assert.deepEqual(v.legalMoves, []);
});
