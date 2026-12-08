'use strict';

// gem-td 遊戲邏輯：建立 / 重置、地圖、抽寶石、開局

const C = require('../config');
const B = require('../builder');
const R = require('../relay');
const { ringLayout } = require('../ringLayout');
const { GameError, rollGems, boardOf, isCoop, refreshPath, maxLives, activeIds } = require('./util');
const { cancelAllJobs } = require('./builders');

// ── 建立 / 重置 ─────────────────────────────────────────────────
// 合作迷宮試玩統計（第 8 節）：局結束時寫成一筆 JSON（見 buildPlaytestRecord），不進排行榜也不送前端
const blankCoopStats = () => ({
  blocked: 0, // 路線從「有通路」變成「必須拆牆」的次數
  cellTaken: 0, // 同格被搶（CELL_TAKEN）次數
  cancels: 0, // 玩家按取消、把進行中的工作放掉
  replaced: 0, // 沒按取消，但移動或改派新工作而放掉原本的工作
  rejected: 0, // 走到現場才被拒（格子被搶、會封路）
  demolishes: 0, // 建造階段拆掉的餅乾牆
  wallsBroken: 0, // 波次中被蟲打破的牆
  towersBroken: 0, // 波次中被蟲打破的塔
  byPlayer: {}, // id → { demolishOwn, demolishOthers, cellTaken, cancels }
});

function blankRun() {
  return {
    wave: 0, // 已打完的波數
    lives: C.START_LIVES,
    board: null,
    nextTowerId: 1,
    players: {},
    playerIds: [],
    startCount: 0, // 開局人數（環形接力是區域數）；獨立血量多人局剩一人時判定勝負
    humanIds: [], // 開局的真人（環形接力的其餘區域由假人控制）
    shared: null, // 合作迷宮：全隊共用的棋盤 { grid, path, sim, skillCd, leaked }；其他模式是 null
    ring: null, // 環形接力（區域數 ≥ 2）：{ layout, events, hub }；單人模式與區域數 1 是 null
    devBoss: false, // 開發測試：下一波改成繞全圈的首領，不推進波數
    tainted: false, // 用過開發測試功能：不列入排行榜
    pendingWinners: null, // 打完所有波次時的勝負；最後的傷害測試結束後才結算
    testAt: null, // 正在進行（或準備進行）的傷害測試，是打完第幾波之後的加賽；沒有就是 null
    buildEndsAt: null,
    speed: 1,
    paused: false, // 單人遊戲可暫停
    pausedLeft: null, // 暫停時建造階段剩下的毫秒數
    startedAt: null, // 開局時間（毫秒），算通關時間用
    pausedMs: 0, // 累計暫停的毫秒數，不計入通關時間
    pausedSince: null,
    aborted: false, // 房主提早結束：不列入排行榜
    finishedAt: null,
    records: null,
    playtest: null, // 合作迷宮試玩紀錄（局結束時產生，index.js 寫檔；不送前端）
    result: null,
  };
}

function createGame() {
  return { phase: 'waiting', options: { ...C.DEFAULT_OPTIONS }, ...blankRun() };
}

function resetGame(game) {
  Object.assign(game, { phase: 'waiting', ...blankRun() });
}

function resolveOptions(raw = {}) {
  const mode = C.MODES.includes(raw.mode) ? raw.mode : C.DEFAULT_OPTIONS.mode;
  return {
    mode,
    zones: Number.isInteger(raw.zones) && raw.zones >= C.MIN_ZONES && raw.zones <= C.MAX_ZONES ? raw.zones : C.DEFAULT_OPTIONS.zones,
    waves: C.WAVE_CHOICES.includes(raw.waves) ? raw.waves : C.DEFAULT_OPTIONS.waves,
    buildSeconds: C.BUILD_SECOND_CHOICES.includes(raw.buildSeconds) ? raw.buildSeconds : C.DEFAULT_OPTIONS.buildSeconds,
    // 環形接力與合作迷宮強制共用血量
    livesMode: mode === 'relay' || mode === 'coop' ? 'team' : C.LIVES_MODES.includes(raw.livesMode) ? raw.livesMode : C.DEFAULT_OPTIONS.livesMode,
    difficulty: C.DIFFICULTY_IDS.includes(raw.difficulty) ? raw.difficulty : C.DEFAULT_OPTIONS.difficulty,
    // 合作迷宮先不做傷害測試（成績不列入排行榜）
    damageTest: mode === 'coop' ? false : typeof raw.damageTest === 'boolean' ? raw.damageTest : C.DEFAULT_OPTIONS.damageTest,
    // 地圖：0~MAP_COUNT-1 指定一張，'random' 每局隨機（環形接力開局時固定用 0 號）
    // 合作迷宮的建造方式：builder = 建造者走到現場施工；instant = 點了立刻蓋好
    ...(mode === 'coop' ? { buildMode: C.COOP.buildModes.includes(raw.buildMode) ? raw.buildMode : C.COOP.buildMode } : {}),
    map: raw.map === 'random' || (Number.isInteger(raw.map) && raw.map >= 0 && raw.map < C.MAP_COUNT) ? raw.map : C.DEFAULT_OPTIONS.map,
  };
}

function makeBoard(mapId = 0, rng = Math.random) {
  const map = mapId === 'random'
    ? { id: C.RANDOM_MAP.id, name: C.RANDOM_MAP.name, ...C.randomLayout(C.RANDOM_MAP.checkpoints, rng) }
    : C.MAP_LAYOUTS[mapId] ?? C.MAP_LAYOUTS[0];
  const size = C.BOARD_SIZE;
  const toCell = ([rx, ry]) => ({ x: Math.round(rx * (size - 1)), y: Math.round(ry * (size - 1)) });
  return {
    width: size,
    height: size,
    mapId: map.id,
    mapName: map.name,
    start: toCell(map.start),
    checkpoints: map.checkpoints.map(toCell),
    end: toCell(map.end),
  };
}

// 合作迷宮的大地圖：尺寸與路徑點數依人數而定
function makeCoopBoard(playerCount, rng = Math.random) {
  const size = C.COOP.sizes[playerCount] ?? C.COOP.sizes[2];
  const layout = C.coopLayout(playerCount, rng);
  const toCell = ([rx, ry]) => ({ x: Math.round(rx * (size - 1)), y: Math.round(ry * (size - 1)) });
  return {
    width: size,
    height: size,
    mapId: layout.id,
    mapName: layout.name,
    start: toCell(layout.start),
    checkpoints: layout.checkpoints.map(toCell),
    end: toCell(layout.end),
  };
}

function enterBuild(game, { now, rng }) {
  game.phase = 'build';
  game.paused = false;
  game.pausedLeft = null;
  game.buildEndsAt = game.options.buildSeconds ? now + game.options.buildSeconds * 1000 : null;
  for (const id of game.playerIds) boardOf(game, game.players[id]).sim = null;
  if (isCoop(game)) cancelAllJobs(game);
  for (const id of activeIds(game)) {
    const p = game.players[id];
    if (p.left) {
      // 離開的人：他的區停止建造，塔繼續攻擊
      Object.assign(p, { pending: [], resolved: true, ready: true, undo: [], rerolls: 0, livesBought: 0 });
      continue;
    }
    p.pending = rollGems(p.quality, rng, p.wish);
    p.wish = null; // 許願只管這一回合
    p.rerolls = 0;
    p.livesBought = 0;
    p.resolved = false;
    p.ready = false;
    p.undo = [];
  }
}

function startGame(game, ids, { now, rng = Math.random }) {
  if (game.phase !== 'waiting') throw new GameError('BAD_PHASE', '遊戲已經開始了');
  if (ids.length < C.MIN_PLAYERS || ids.length > C.MAX_PLAYERS) {
    throw new GameError('BAD_PLAYER_COUNT', `需要 ${C.MIN_PLAYERS}～${C.MAX_PLAYERS} 位玩家`);
  }
  const options = game.options;
  const coop = options.mode === 'coop';
  if (coop && (ids.length < C.COOP.minPlayers || ids.length > C.COOP.maxPlayers)) {
    throw new GameError('BAD_PLAYER_COUNT', `合作迷宮需要 ${C.COOP.minPlayers}～${C.COOP.maxPlayers} 位玩家`);
  }
  Object.assign(game, blankRun());
  // 環形接力：區域數 = 玩家數（多人）；單一真人時由設定決定，其餘區域由假人控制
  const relay = options.mode === 'relay';
  const zoneCount = relay ? (ids.length > 1 ? ids.length : options.zones) : ids.length;
  const zoneIds = [...ids, ...Array.from({ length: zoneCount - ids.length }, (_, i) => `bot-${i + 1}`)];
  game.playerIds = zoneIds;
  game.humanIds = [...ids];
  game.startCount = zoneIds.length;
  game.startedAt = now;
  game.lives = maxLives(game);
  const mapOpt = game.options.map ?? C.DEFAULT_OPTIONS.map;
  game.board = coop ? makeCoopBoard(ids.length, rng) : makeBoard(relay ? 0 : mapOpt, rng);
  if (coop) {
    game.shared = { grid: new Map(), path: [], sim: null, leaked: 0, skillCd: Object.fromEntries(C.SKILL_IDS.map(sid => [sid, 0])) };
    // 每位玩家一個建造者，從起點出發
    // 圍著起點散開站，名字與模型才不會疊成一個點
    const spots = B.spreadStarts(game.board.start.x + 0.5, game.board.start.y + 0.5, zoneIds.length, { width: game.board.width, height: game.board.height });
    game.shared.builders = Object.fromEntries(zoneIds.map((id, i) => [id, B.createBuilder(spots[i].x, spots[i].y)]));
    game.shared.stats = blankCoopStats();
  }
  if (relay && zoneIds.length > 1) game.ring = { layout: ringLayout(zoneIds.length, game.board), events: [], hub: null, eventsFor: null };
  for (const id of zoneIds) {
    const p = {
      bot: !ids.includes(id), left: false, rstats: R.blankStats(),
      gold: C.START_GOLD, quality: 1, research: { damage: 0, speed: 0, range: 0 }, pending: [], rerolls: 0, resolved: false, ready: false,
      lives: C.START_LIVES, out: false, outWave: 0,
      stats: { leaked: 0, peakGold: 0, lifeBought: 0, killGold: 0, maxPath: 0, tests: [] },
      towers: [],
      skillCd: game.shared ? game.shared.skillCd : Object.fromEntries(C.SKILL_IDS.map(sid => [sid, 0])), // 技能冷卻（波數）；合作迷宮全隊共用同一份
      grid: new Map(), // "x,y" → tower
      path: [],
      sim: null,
    };
    game.players[id] = p;
    refreshPath(game, p);
  }
  enterBuild(game, { now, rng });
}

module.exports = {
  createGame, resetGame, resolveOptions, enterBuild, startGame,
};
