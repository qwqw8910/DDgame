'use strict';

// gem-td 遊戲邏輯：合作迷宮：建造者與工作

const C = require('../config');
const B = require('../builder');
const { GameError, keyOf, playerStat, noteRoute, noteCellTaken, isWaypoint, isCoop, allTowers, routeOfBoard, refreshPath, playerOf, requireActiveBuild, towerById } = require('./util');
const { placeGem } = require('./placement');
const { removeStone } = require('./shop');

// ── 合作迷宮：建造者與工作 ──────────────────────────────────────
const isBuilderMode = game => isCoop(game) && game.options.buildMode === 'builder';

// 放棄一件工作：施工中的格子釋放（寶石一直在手牌，不需要退回）
function releaseJob(game, job) {
  if (job?.started && job.type === 'build') {
    game.shared.grid.delete(keyOf(job.x, job.y));
    refreshPath(game, null);
  }
  return job;
}

// 移動或改派而放掉原本的工作（沒按取消）
const noteReplaced = (game, job) => { if (job) game.shared.stats.replaced += 1; };

function cancelJobOf(game, playerId) {
  const b = game.shared.builders[playerId];
  if (b) releaseJob(game, B.cancelJob(b));
}

function cancelAllJobs(game) {
  for (const id of Object.keys(game.shared.builders)) cancelJobOf(game, id);
}

function requireBuilder(game, playerId) {
  requireActiveBuild(game);
  if (!isBuilderMode(game)) throw new GameError('BAD_MODE', '這個模式沒有建造者');
  const p = playerOf(game, playerId);
  if (p.left) throw new GameError('NOT_PLAYER', '你已經離開了');
  return game.shared.builders[playerId];
}

const inBoard = (game, x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < game.board.width && y < game.board.height;

// 建造者走到指定位置（座標是格，可有小數）；會取消目前的工作
function moveBuilder(game, playerId, x, y) {
  const b = requireBuilder(game, playerId);
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new GameError('BAD_CELL', '位置不正確');
  const { width, height } = game.board;
  noteReplaced(game, releaseJob(game, B.moveTo(b, Math.min(width - 0.5, Math.max(0.5, x)), Math.min(height - 0.5, Math.max(0.5, y)))));
}

// 指派建造者去某格蓋手牌第 slot 顆；已經在做別的就取消那件（沒有損失）
function buildAt(game, playerId, slot, x, y) {
  const b = requireBuilder(game, playerId);
  const p = game.players[playerId];
  if (!p.pending.some(g => g.slot === slot)) throw new GameError('BAD_SLOT', '這個甜點已經放下了');
  if (!inBoard(game, x, y)) throw new GameError('BAD_CELL', '超出地圖範圍');
  if (isWaypoint(game.board, x, y)) throw new GameError('BAD_CELL', '路徑點不能擺放');
  if (game.shared.grid.has(keyOf(x, y))) {
    noteCellTaken(game, playerId);
    throw new GameError('CELL_TAKEN', '這格已經有東西了');
  }
  const job = { type: 'build', slot, x, y, duration: C.COOP.buildSeconds };
  // 手上正在蓋東西：接在後面排隊（最多 5 件）；同一顆或同一格不重複排
  if (b.job?.type === 'build') {
    const all = [b.job, ...b.queue];
    if (all.some(j => j.slot === slot || (j.x === x && j.y === y))) throw new GameError('BAD_SLOT', '這顆甜點或這格已經排進去了');
    if (!B.queueJob(b, job, 5)) throw new GameError('QUEUE_FULL', '最多先排 5 顆');
    return;
  }
  noteReplaced(game, releaseJob(game, B.assignJob(b, job)));
}

// 指派建造者去拆自己的餅乾牆（要時間，不收金幣）
function demolishAt(game, playerId, towerId) {
  const b = requireBuilder(game, playerId);
  // 建造階段任何人都能免費拆餅乾牆（防止有人惡意堵路）；塔不能被別人拆
  const t = allTowers(game).find(o => o.id === towerId);
  if (!t || t.kind !== 'stone') throw new GameError('BAD_TOWER', '只能拆除餅乾牆');
  noteReplaced(game, releaseJob(game, B.assignJob(b, { type: 'demolish', towerId, owner: t.owner, x: t.x, y: t.y, duration: C.COOP.demolishSeconds })));
}

function cancelJobCommand(game, playerId) {
  requireBuilder(game, playerId);
  if (game.shared.builders[playerId].job) {
    game.shared.stats.cancels += 1;
    playerStat(game, playerId).cancels += 1;
  }
  cancelJobOf(game, playerId);
}

// 到場、開始施工那一刻：蓋的格子立刻算障礙物（路線預覽馬上更新）；不行就作廢
function startJob(game, playerId, job) {
  const p = game.players[playerId];
  const grid = game.shared.grid;
  if (job.type === 'demolish') return towerById(game.players[job.owner], job.towerId)?.kind === 'stone';
  const key = keyOf(job.x, job.y);
  if (!p.pending.some(g => g.slot === job.slot) || grid.has(key)) return false;
  grid.set(key, { reserved: true, owner: playerId });
  const route = routeOfBoard(game, game.shared);
  if (!route) {
    grid.delete(key);
    return false;
  }
  game.shared.path = route.path;
  game.shared.route = route;
  noteRoute(game, route);
  return true;
}

function finishJob(game, playerId, job) {
  if (job.type === 'build') {
    game.shared.grid.delete(keyOf(job.x, job.y)); // 保留的格子換成正式的塔
    placeGem(game, playerId, job.slot, job.x, job.y);
  } else {
    removeStone(game, job.owner, job.towerId, playerId); // 牆屬於放下的人，金幣照舊不收
  }
}

// 建造階段的步進（index.js 每 100ms 呼叫）。回傳 { changed, errors }：
// changed = 有工作開始、作廢或完成（要推送 gt:state）；errors = 作廢的原因，個別通知那位玩家
function stepBuilders(game, dt) {
  const out = { changed: false, errors: [] };
  if (game.phase !== 'build' || !isBuilderMode(game)) return out;
  for (const id of game.playerIds) {
    const p = game.players[id];
    const b = game.shared.builders[id];
    if (!b || p.out || p.left) continue;
    const events = B.stepBuilder(b, dt, { speed: C.COOP.builderSpeed, range: C.COOP.buildRange, onStart: job => startJob(game, id, job) });
    for (const ev of events) {
      out.changed = true;
      if (ev.type === 'reject') {
        const taken = game.shared.grid.has(keyOf(ev.job.x, ev.job.y));
        game.shared.stats.rejected += 1;
        if (taken) noteCellTaken(game, id);
        out.errors.push({ playerId: id, code: taken ? 'CELL_TAKEN' : 'PATH_BLOCKED', message: taken ? '這格已經有東西了' : '不能封死怪物的路線' });
      } else if (ev.type === 'done') {
        try {
          finishJob(game, id, ev.job);
        } catch (err) {
          if (!(err instanceof GameError)) throw err;
          out.errors.push({ playerId: id, code: err.code, message: err.message });
        }
      }
    }
  }
  return out;
}

// 建造者位置與工作進度（約 10Hz 的 volatile 快照；工作的起訖變動走 gt:state）
function builderFrame(game) {
  if (!isCoop(game) || !game.shared.builders) return null;
  return {
    builders: game.playerIds.map((id) => {
      const b = game.shared.builders[id];
      const job = b.job;
      return { id, x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100, p: job?.started ? Math.min(1, job.progress / job.duration) : 0 };
    }),
  };
}

const builderView = game => (!isBuilderMode(game) ? null : game.playerIds.map((id) => {
  const b = game.shared.builders[id];
  const j = b.job;
  return {
    id, x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100,
    queue: b.queue.map(q => ({ slot: q.slot, x: q.x, y: q.y })),
    job: j ? { type: j.type, x: j.x, y: j.y, slot: j.slot ?? null, towerId: j.towerId ?? null, started: j.started, p: j.started ? Math.min(1, j.progress / j.duration) : 0 } : null,
  };
}));

module.exports = {
  isBuilderMode, cancelJobOf, cancelAllJobs, moveBuilder, buildAt, demolishAt, cancelJobCommand, stepBuilders, builderFrame, builderView,
};
