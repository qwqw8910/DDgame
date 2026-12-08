'use strict';

// gem-td 遊戲邏輯：準備 / 開波、tick、波次結束、離場

const C = require('../config');
const R = require('../relay');
const { createWave, stepWave, castSkill: simCastSkill } = require('../waveSim');
const { GameError, noteRoute, boardOf, isCoop, allTowers, isBreach, breachCost, refreshPath, isTeam, isRelay, humansLeft, livesPool, activeIds, isTestWave, isLastWave, playerOf, requireBuild, freshOf } = require('./util');
const { cancelJobOf, cancelAllJobs } = require('./builders');
const { placeGem } = require('./placement');
const { keepGem, mergeGain, mergeGem } = require('./shop');
const { enterBuild } = require('./setup');
const { bankWave, recordRelayEvents, finishGame } = require('./results');

// ── 準備 / 開波 ─────────────────────────────────────────────────
function setReady(game, playerId) {
  requireBuild(game);
  if (game.paused) throw new GameError('PAUSED', '遊戲暫停中');
  const p = playerOf(game, playerId);
  if (!p.resolved) throw new GameError('NOT_RESOLVED', '請先決定要保留哪個甜點');
  p.ready = true;
}

function allReady(game, onlineIds) {
  const online = activeIds(game).filter(id => onlineIds.includes(id));
  return online.length > 0 && online.every(id => game.players[id].ready);
}

// 時間到還沒選完：剩下的寶石隨機放，保留等級最高的（能合成就合成）
// 暫停中玩家離開（單人接力）也會走到這裡：這是系統代選，不是玩家操作，暫時放行
function autoResolve(game, playerId, rng = Math.random) {
  const wasPaused = game.paused;
  game.paused = false;
  try { autoResolveInner(game, playerId, rng); } finally { game.paused = wasPaused; }
}

function autoResolveInner(game, playerId, rng) {
  const p = game.players[playerId];
  if (isCoop(game)) cancelJobOf(game, playerId); // 還在施工的先放棄，剩下的寶石由下面隨機放
  if (p.resolved) return;
  const { width, height } = game.board;

  while (p.pending.length) {
    const { slot } = p.pending[0];
    let placed = false;
    for (let attempt = 0; attempt < 80 && !placed; attempt++) {
      try {
        placeGem(game, playerId, slot, Math.floor(rng() * width), Math.floor(rng() * height));
        placed = true;
      } catch (err) {
        if (!(err instanceof GameError)) throw err;
      }
    }
    if (!placed) p.pending.shift(); // 地圖滿了：這顆作廢
  }

  const fresh = freshOf(p);
  if (!fresh.length) { p.resolved = true; return; }
  const best = fresh.reduce((a, b) => (
    b.level + mergeGain(p, b) > a.level + mergeGain(p, a) ? b : a
  ));
  if (mergeGain(p, best) > 0) mergeGem(game, playerId, best.id);
  else keepGem(game, playerId, best.id);
}

function startWave(game, { rng = Math.random } = {}) {
  requireBuild(game);
  if (isCoop(game)) cancelAllJobs(game);
  for (const id of activeIds(game)) autoResolve(game, id, rng);
  game.phase = 'wave';
  game.buildEndsAt = null;
  if (isRelay(game)) game.ring.hub = R.createHub(game.ring);
  if (isCoop(game)) {
    const b = game.shared;
    refreshPath(game, null);
    b.sim = createWave({
      route: b.route,
      breach: isBreach(game) ? {
        grid: b.grid,
        costOf: breachCost(b.grid),
        // 牆的血量隨波數成長；塔遠高於餅乾牆
        hpOf: (v, wave) => (C.COOP.wallHpBase + C.COOP.wallHpPerWave * wave) * (v.kind === 'stone' ? 1 : C.COOP.towerHpMult),
        onBroken: (tower) => { // 被打破的牆／塔直接消失（擁有者損失）
          const owner = game.players[tower.owner];
          if (owner) owner.towers = owner.towers.filter(t => t !== tower);
          b.stats[tower.kind === 'stone' ? 'wallsBroken' : 'towersBroken'] += 1;
        },
        onRepath: (route) => { b.path = route.path; b.route = route; noteRoute(game, route); },
      } : null,
      coop: { n: game.startCount },
      devBoss: game.devBoss,
      board: game.board,
      towers: allTowers(game),
      path: b.path,
      wave: game.wave + 1,
      totalWaves: game.options.waves,
      testAt: game.testAt,
      difficulty: game.options.difficulty,
      pool: game, // 合作迷宮固定共用血量
      research: t => game.players[t.owner].research, // 每座塔套自己擁有者的研究
      skillCd: b.skillCd,
    });
    return;
  }
  for (const id of activeIds(game)) {
    const p = game.players[id];
    const b = boardOf(game, p);
    // 排行榜的「最長路徑」只算開波當下蟲真的要走的路（建好再拆掉不算）
    p.stats.maxPath = Math.max(p.stats.maxPath ?? 0, Math.max(0, b.path.length - 1));
    b.sim = createWave({
      relay: isRelay(game) ? { zone: game.playerIds.indexOf(id), n: game.playerIds.length, hub: game.ring.hub } : null,
      devBoss: game.devBoss,
      board: game.board,
      towers: p.towers,
      path: b.path,
      wave: game.wave + 1,
      totalWaves: game.options.waves,
      testAt: game.testAt,
      difficulty: game.options.difficulty,
      pool: isTestWave(game) ? { lives: 1 } : livesPool(game, p), // 傷害測試的怪不會扣血
      research: p.research,
      skillCd: p.skillCd,
    });
  }
}

// 波次中施放主動技能（只作用在自己的地圖）
function castSkill(game, playerId, skill) {
  if (game.phase !== 'wave') throw new GameError('BAD_PHASE', '只有出怪時可以使用技能');
  if (game.paused) throw new GameError('PAUSED', '遊戲暫停中');
  if (isRelay(game)) throw new GameError('NO_SKILL', '環形接力不能使用技能');
  const p = playerOf(game, playerId);
  const { sim } = boardOf(game, p);
  if (!sim) throw new GameError('NO_SKILL', '這一波不能使用技能');
  try {
    simCastSkill(sim, skill);
  } catch (err) {
    throw new GameError('NO_SKILL', err.message);
  }
}

function setSpeed(game, speed) {
  if (!C.SPEED_CHOICES.includes(speed)) throw new GameError('BAD_ARG', '不支援的速度');
  game.speed = speed;
}

// 暫停只開放單人遊戲；建造階段會凍結倒數，恢復時從剩下的時間繼續
function setPaused(game, paused, { now }) {
  const solo = isRelay(game) ? humansLeft(game) === 1 : game.startCount === 1;
  if (!solo) throw new GameError('FORBIDDEN', isRelay(game) ? '只有一位真人時可以暫停' : '只有單人遊戲可以暫停');
  if (game.phase !== 'build' && game.phase !== 'wave') throw new GameError('BAD_PHASE', '現在不能暫停');
  paused = !!paused;
  if (paused === game.paused) return;
  game.paused = paused;
  if (paused) game.pausedSince = now;
  else if (game.pausedSince !== null) { game.pausedMs += now - game.pausedSince; game.pausedSince = null; }
  if (game.phase !== 'build') return;
  if (paused) {
    game.pausedLeft = game.buildEndsAt === null ? null : Math.max(0, game.buildEndsAt - now);
    game.buildEndsAt = null;
  } else {
    game.buildEndsAt = game.pausedLeft === null ? null : now + game.pausedLeft;
    game.pausedLeft = null;
  }
}

// 勝負是否已定：回傳贏家名單，還沒分出來回傳 null
function decidedWinners(game) {
  if (isTeam(game)) return game.lives <= 0 ? [] : null;
  const alive = activeIds(game);
  if (!alive.length) return [];
  return game.startCount > 1 && alive.length === 1 ? alive : null;
}

function eliminate(game, id) {
  const p = game.players[id];
  p.out = true;
  p.outWave = game.wave + 1;
  p.ready = false;
  const { sim } = boardOf(game, p);
  sim.monsters = [];
  sim.done = true;
}

// 前進 dt 秒。done：所有地圖都打完或勝負已定（結算由 finishWave 處理）；out：這一步出局的玩家
function tick(game, dt, rng = Math.random) {
  if (game.phase !== 'wave') return { done: false, out: [] };
  if (isRelay(game)) return tickRelay(game, dt, rng);
  if (isCoop(game)) {
    const { sim } = game.shared;
    if (!sim.done) sim.done = stepWave(sim, dt, rng);
    const changed = sim.changed;
    sim.changed = false;
    return { done: decidedWinners(game) !== null || sim.done, out: [], changed };
  }
  const out = [];
  for (const id of activeIds(game)) {
    const p = game.players[id];
    const { sim } = boardOf(game, p);
    if (!sim.done) sim.done = stepWave(sim, dt, rng);
    if (!isTeam(game) && p.lives <= 0) {
      eliminate(game, id);
      out.push(id);
    }
  }
  const done = decidedWinners(game) !== null || activeIds(game).every(id => boardOf(game, game.players[id]).sim.done);
  return { done, out };
}

// 環形接力：每區都照常推進（區裡的蟲走完就交給輸送帶），直到整圈的蟲都出完、打完、走完
function tickRelay(game, dt, rng) {
  const sims = game.playerIds.map(id => boardOf(game, game.players[id]).sim);
  for (const sim of sims) stepWave(sim, dt, rng);
  R.stepTransit(game.ring.hub, sims, dt);
  const done = game.lives <= 0 || R.waveClear(game.ring.hub, sims);
  if (done) for (const sim of sims) sim.done = true;
  return { done, out: [] };
}

// 打完最後一波：共用血量全隊贏；獨立血量比剩餘血量，同分並列
function lastWaveWinners(game) {
  const alive = activeIds(game);
  if (isTeam(game)) return alive;
  const best = Math.max(...alive.map(id => game.players[id].lives));
  return alive.filter(id => game.players[id].lives === best);
}

// 中途的傷害測試依傷害比例發金幣，在進入下一波建造前入帳
function rewardTest(game) {
  // 環形接力：依隊伍總傷害發獎，每區拿到一樣的額度
  const teamDamage = isRelay(game)
    ? game.playerIds.reduce((n, id) => n + (game.players[id].stats.tests.find(t => t.at === game.testAt)?.damage ?? 0), 0)
    : null;
  for (const id of activeIds(game)) {
    const p = game.players[id];
    const entry = p.stats.tests.find(t => t.at === game.testAt);
    if (!entry) continue;
    entry.reward = C.testReward(entry.at, teamDamage ?? entry.damage, entry.maxHp);
    p.gold += entry.reward;
    p.stats.peakGold = Math.max(p.stats.peakGold, p.gold);
  }
}

function finishWave(game, { now, rng = Math.random }) {
  if (game.phase !== 'wave') return { finished: game.phase === 'finished' };

  recordRelayEvents(game);
  bankWave(game);
  const winners = decidedWinners(game);
  if (winners) {
    finishGame(game, winners);
    return { finished: true };
  }

  // 開發測試的首領波：不推進波數、不發獎勵，打完回到建造；這局不列入排行榜
  if (game.devBoss) {
    game.devBoss = false;
    game.tainted = true;
    enterBuild(game, { now, rng });
    return { finished: false };
  }

  // 傷害測試打完：中途的測試接著回到建造；最後一場用打完正式波次時就定下來的勝負結算
  if (isTestWave(game)) {
    const last = isLastWave(game);
    if (!last) rewardTest(game);
    game.testAt = null;
    if (last) {
      finishGame(game, game.pendingWinners ?? []);
      return { finished: true };
    }
    enterBuild(game, { now, rng });
    return { finished: false };
  }

  game.wave += 1;
  const bonus = Math.round(C.waveClearBonus(game.wave) * (isRelay(game) ? C.RELAY_CLEAR_BONUS_SHARE : 1));
  for (const id of activeIds(game)) {
    const p = game.players[id];
    const { sim } = boardOf(game, p);
    const bornShare = sim.relay?.hub.credit?.[sim.relay.zone] ?? 0; // 別區補救我漏出去的蟲，我分到的擊殺金
    const earned = sim.coop ? (sim.earnedBy[id] ?? 0) : sim.earned; // 合作迷宮：只拿自己的塔打出的擊殺金
    p.gold += earned + bornShare + bonus + C.interestOn(p.gold);
    if (sim.coop) p.stats.killGold += earned; // 結算畫面的「各人擊殺金」
    p.stats.peakGold = Math.max(p.stats.peakGold, p.gold);
  }

  const last = isLastWave(game);
  if (last && !game.options.damageTest) {
    finishGame(game, lastWaveWinners(game));
    return { finished: true };
  }
  if (last) game.pendingWinners = lastWaveWinners(game);
  // 每 15 波與最後一波之後，多一個傷害測試
  if (game.options.damageTest && C.testAfterWave(game.wave, game.options.waves)) game.testAt = game.wave;
  enterBuild(game, { now, rng });
  return { finished: false };
}

function finishNow(game) {
  if (game.phase !== 'build' && game.phase !== 'wave') throw new GameError('BAD_PHASE', '目前沒有進行中的遊戲');
  game.aborted = true;
  finishGame(game, []);
}

// 開發／測試：直接放出繞全圈的首領（只在環形接力的建造階段）。呼叫端接著開波
function startBossWave(game) {
  requireBuild(game);
  if (!isRelay(game)) throw new GameError('BAD_PHASE', '只有環形接力可以測試首領波');
  if (isTestWave(game)) throw new GameError('BAD_PHASE', '傷害測試前不能插入首領波');
  game.devBoss = true;
}

// 玩家離開：他的地圖跟著收掉；回傳剩餘人數。波次中的勝負由下一次 tick 判定
// 環形接力：環不收，他的區停止建造（塔繼續攻擊）；剩餘人數指還在場的真人
function leavePlayer(game, playerId) {
  if (isRelay(game) || isCoop(game)) {
    if (!game.humanIds.includes(playerId) || game.players[playerId].left) return { changed: false, remaining: humansLeft(game), finished: false };
    const p = game.players[playerId];
    if (game.phase === 'build') autoResolve(game, playerId); // 手上的甜點先收尾，不留半成品
    Object.assign(p, { left: true, bot: true, pending: [], resolved: true, ready: true, undo: [] });
    return { changed: true, remaining: humansLeft(game), finished: false };
  }
  if (!game.playerIds.includes(playerId)) return { changed: false, remaining: game.playerIds.length, finished: false };
  game.playerIds = game.playerIds.filter(id => id !== playerId);
  const winners = game.phase === 'build' && game.playerIds.length ? decidedWinners(game) : null;
  if (winners) finishGame(game, winners);
  return { changed: true, remaining: game.playerIds.length, finished: !!winners };
}

module.exports = {
  setReady, allReady, autoResolve, startWave, castSkill, setSpeed, setPaused, tick, finishWave, finishNow, startBossWave, leavePlayer,
};
