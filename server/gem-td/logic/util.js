'use strict';

// gem-td 遊戲邏輯：共用小工具與檢查

const C = require('../config');
const { findFullPath, findFullRoute } = require('../pathing');

class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const keyOf = (x, y) => `${x},${y}`;

const playerStat = (game, id) => (game.shared.stats.byPlayer[id] ??= { demolishOwn: 0, demolishOthers: 0, cellTaken: 0, cancels: 0 });

// 記下目前路線；從通路變成必須拆牆才算一次「堵死」
function noteRoute(game, route) {
  const st = game.shared?.stats;
  if (!st || !route) return;
  const blocked = route.breaches.length > 0;
  if (blocked && !game.shared.wasBlocked) st.blocked += 1;
  game.shared.wasBlocked = blocked;
}

const noteCellTaken = (game, id) => {
  game.shared.stats.cellTaken += 1;
  playerStat(game, id).cellTaken += 1;
};

function isWaypoint(board, x, y) {
  return [board.start, board.end, ...board.checkpoints].some(p => p.x === x && p.y === y);
}

const rollLevel = (quality, rng, boost = 0) => rollLevelWith(C.QUALITY_RATES[Math.min(quality + boost, C.QUALITY_RATES.length) - 1], rng);

function rollLevelWith(weights, rng) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i + 1;
  }
  return weights.findLastIndex(w => w > 0) + 1;
}

function rollGems(quality, rng, wish = null) {
  const kinds = Object.keys(C.GEMS);
  const favored = wish ? C.GEM_CATEGORIES[wish.category]?.kinds : null;
  const pick = () => kinds[Math.floor(rng() * kinds.length)];
  const pickFrom = list => list[Math.floor(rng() * list.length)];
  const gems = Array.from({ length: C.GEMS_PER_ROUND }, (_, slot) => ({
    slot,
    // 許願只影響第 0 格（格子本來就是隨機的），其餘格照原本抽
    kind: favored && slot === 0 && rng() < C.WISH_STACK_RATES[wish.stacks - 1] ? pickFrom(favored) : pick(),
    level: rollLevel(quality, rng, favored && slot === 0 && wish.stacks >= C.WISH_LEVEL_STACK ? 1 : 0),
  }));
  return gems;
}

// 棋盤狀態（grid 佔格、path 路線、sim 這一波的模擬）的歸屬。
// 現有模式每人一張地圖，所以就是玩家自己；合作迷宮會改回傳全隊共用的那一份。
// 塔的清單（p.towers）仍是「這位玩家擁有的塔」，不在這裡。
const boardOf = (game, p) => game.shared ?? p;

const isCoop = game => !!game.shared;

// 全隊所有的塔（合作迷宮開波與畫面用）；p.towers 仍只是自己擁有的
const allTowers = game => game.playerIds.flatMap(id => game.players[id].towers);

// 堵死策略：合作迷宮預設 breach（允許堵死，怪物拆牆）；'validate' 與其他模式放置時不能封路
const isBreach = game => isCoop(game) && C.COOP.blockPolicy === 'breach';

// 加權尋路的成本：空地 1，餅乾牆與塔（含施工中的格子）遠高於繞路，所以有通路一定走通路
const breachCost = grid => (x, y) => {
  const v = grid.get(keyOf(x, y));
  if (!v) return 1;
  return v !== true && v.kind === 'stone' ? C.COOP.wallCost : C.COOP.towerCost;
};

// 這張地圖目前的路線 { path, legStarts, breaches }；validate 下走不通回傳 null
function routeOfBoard(game, b) {
  if (isBreach(game)) return findFullRoute(game.board, breachCost(b.grid));
  const path = findFullPath(game.board, (x, y) => b.grid.has(keyOf(x, y)));
  return path && { path, legStarts: null, breaches: [] };
}

function refreshPath(game, p) {
  const b = p ? boardOf(game, p) : game.shared;
  const route = routeOfBoard(game, b);
  if (route) { b.path = route.path; b.route = route; if (b === game.shared) noteRoute(game, route); }
}

const isTeam = game => game.options.livesMode === 'team';

const isRelay = game => !!game.ring;

// 環形接力裡還在場的真人（離開的人，他的區停止建造）
const humansLeft = game => game.humanIds.filter(id => !game.players[id].left).length;

// 只有一位真人：可暫停，也能切到任何一區操作（開發與測試用）
const soloRelay = game => isRelay(game) && humansLeft(game) === 1;

// 玩家動作實際作用的區：單人接力時是正在看的那區，否則就是自己的區
const actorOf = (game, playerId, watchId) => (
  soloRelay(game) && game.humanIds.includes(playerId) && game.playerIds.includes(watchId) ? watchId : playerId
);

// 每張地圖都會漏怪，共用血量跟著人數加，每張地圖分到的血量才跟單人一樣
const maxLives = game => (isTeam(game) ? C.START_LIVES * Math.max(1, game.startCount) : C.START_LIVES);

const livesPool = (game, p) => (isTeam(game) ? game : p);

const activeIds = game => game.playerIds.filter(id => !game.players[id].out);

// 正式波次都打完之後多出來的那一波：傷害測試
const isTestWave = game => game.testAt !== null;

const isEndless = game => game.options.waves === C.ENDLESS;

const isLastWave = game => !isEndless(game) && game.wave >= game.options.waves;

const pickOne = (list, rng) => list[Math.floor(rng() * list.length)];

// ── 檢查工具 ────────────────────────────────────────────────────
function playerOf(game, playerId) {
  const p = game.players[playerId];
  if (!p || !game.playerIds.includes(playerId)) throw new GameError('NOT_PLAYER', '你不在這場遊戲中');
  if (p.out) throw new GameError('PLAYER_OUT', '你已經出局了');
  return p;
}

function requireBuild(game) {
  if (game.phase !== 'build') throw new GameError('BAD_PHASE', '只有建造階段可以這樣做');
}

// 建造階段的玩家動作：暫停中一律拒絕（否則可以暫停後慢慢蓋，通關秒數又扣掉暫停時間）
// autoResolve 走內部函式，不受影響（暫停時計時器本來就停了）
function requireActiveBuild(game) {
  requireBuild(game);
  if (game.paused) throw new GameError('PAUSED', '遊戲暫停中');
}

function towerById(p, id) {
  return p.towers.find(t => t.id === id) ?? null;
}

const freshOf = p => p.towers.filter(t => t.fresh);

const isGem = t => t.kind !== 'stone';

function toStone(t) {
  t.kind = 'stone';
  t.level = 0;
  t.fresh = false;
}

function spend(p, cost) {
  if (p.gold < cost) throw new GameError('NO_GOLD', `金幣不足，需要 ${cost}`);
  p.gold -= cost;
}

module.exports = {
  GameError, keyOf, playerStat, noteRoute, noteCellTaken, isWaypoint, rollGems, boardOf, isCoop, allTowers, isBreach, breachCost, routeOfBoard, refreshPath, isTeam, isRelay, humansLeft, soloRelay, actorOf, maxLives, livesPool, activeIds, isTestWave, isEndless, isLastWave, playerOf, requireBuild, requireActiveBuild, towerById, freshOf, isGem, toStone, spend,
};
