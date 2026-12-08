'use strict';

// gem-td 遊戲邏輯：還原、買命、放置

const C = require('../config');
const { GameError, keyOf, noteRoute, noteCellTaken, isWaypoint, boardOf, isCoop, routeOfBoard, maxLives, livesPool, isTestWave, playerOf, requireActiveBuild, spend } = require('./util');

// ── 還原（回合內復原）───────────────────────────────────────────
// 每次成功的建造動作前存一份玩家狀態；還原時整份放回去（含金幣）。
// 重骰會清空堆疊（不能靠還原重骰刷運氣）；按準備、進入下一回合後也不能還原。
function takeSnapshot(game, p) {
  return {
    gold: p.gold, quality: p.quality, rerolls: p.rerolls, resolved: p.resolved, livesBought: p.livesBought,
    research: { ...p.research }, wish: p.wish ? { ...p.wish } : null,
    pending: p.pending.map(g => ({ ...g })),
    stats: structuredClone(p.stats),
    towers: p.towers.map(t => ({ ...t })),
    path: boardOf(game, p).path,
    nextTowerId: game.nextTowerId,
    gameLives: game.lives, playerLives: p.lives,
  };
}

function restoreSnapshot(game, p, s) {
  Object.assign(p, {
    gold: s.gold, quality: s.quality, rerolls: s.rerolls, resolved: s.resolved, livesBought: s.livesBought,
    research: s.research, wish: s.wish, pending: s.pending, stats: s.stats, towers: s.towers,
    lives: s.playerLives,
  });
  boardOf(game, p).path = s.path;
  game.nextTowerId = s.nextTowerId;
  game.lives = s.gameLives;
  boardOf(game, p).grid = new Map(p.towers.map(t => [keyOf(t.x, t.y), t]));
}

// 包住會改動玩家狀態的建造動作：成功才記一筆快照，失敗（丟錯）不留痕跡
function undoable(fn) {
  return function wrapped(game, playerId, ...args) {
    const p = game.phase === 'build' && !isCoop(game) ? game.players[playerId] : null;
    const snap = p && !p.out && !p.ready ? takeSnapshot(game, p) : null;
    const result = fn(game, playerId, ...args);
    if (snap) (p.undo ??= []).push(snap);
    return result;
  };
}

function undo(game, playerId) {
  requireActiveBuild(game);
  if (isCoop(game)) throw new GameError('NO_UNDO', '合作迷宮不能還原');
  const p = playerOf(game, playerId);
  if (p.ready) throw new GameError('ALREADY_READY', '已經按下準備，不能還原');
  const snap = p.undo?.pop();
  if (!snap) throw new GameError('NOTHING_TO_UNDO', '沒有可以還原的操作');
  restoreSnapshot(game, p, snap);
}

// ── 買命 ────────────────────────────────────────────────────────
function buyLife(game, playerId) {
  requireActiveBuild(game);
  const p = playerOf(game, playerId);
  if (isTestWave(game)) throw new GameError('BAD_PHASE', '傷害測試不會扣血，不用買命');
  const pool = livesPool(game, p);
  if (pool.lives >= maxLives(game)) throw new GameError('MAX_LIVES', '血量已經是滿的');
  spend(p, C.lifeCost(game.wave));
  p.livesBought = (p.livesBought ?? 0) + 1;
  pool.lives += 1;
  p.stats.lifeBought += 1;
}

// ── 放置 ────────────────────────────────────────────────────────
function placeGem(game, playerId, slot, x, y) {
  requireActiveBuild(game);
  const p = playerOf(game, playerId);
  const index = p.pending.findIndex(g => g.slot === slot);
  if (index < 0) throw new GameError('BAD_SLOT', '這個甜點已經放下了');
  const { board } = game;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= board.width || y >= board.height) {
    throw new GameError('BAD_CELL', '超出地圖範圍');
  }
  if (isWaypoint(board, x, y)) throw new GameError('BAD_CELL', '路徑點不能擺放');
  const key = keyOf(x, y);
  const b = boardOf(game, p);
  if (b.grid.has(key)) {
    // 合作迷宮：同格先到先得，後到者收到 CELL_TAKEN（現有模式維持 BAD_CELL）
    if (isCoop(game)) noteCellTaken(game, playerId);
    throw new GameError(isCoop(game) ? 'CELL_TAKEN' : 'BAD_CELL', '這格已經有東西了');
  }

  b.grid.set(key, true);
  const route = routeOfBoard(game, b);
  if (!route) {
    b.grid.delete(key);
    throw new GameError('PATH_BLOCKED', '不能封死怪物的路線');
  }

  const { kind, level } = p.pending[index];
  // slot：本回合從第幾格放下的（前端在原位置顯示「已放」）；選完後 fresh 變 false 就不再下發
  const tower = { id: game.nextTowerId++, x, y, kind, level, owner: playerId, fresh: true, slot, kills: 0, damage: 0 };
  p.towers.push(tower);
  b.grid.set(key, tower);
  b.path = route.path;
  b.route = route;
  if (isCoop(game)) noteRoute(game, route);
  p.pending.splice(index, 1);
  return tower;
}

module.exports = {
  undoable, undo, buyLife, placeGem,
};
