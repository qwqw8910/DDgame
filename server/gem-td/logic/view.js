'use strict';

// gem-td 遊戲邏輯：視圖

const C = require('../config');
const R = require('../relay');
const { buildSimFrame, skillCooldowns } = require('../waveSim');
const { keyOf, boardOf, isCoop, allTowers, isBreach, isRelay, soloRelay, actorOf, maxLives, livesPool, isTestWave, freshOf } = require('./util');
const { builderView } = require('./builders');
const { mergeGain, availableRecipes } = require('./shop');
const { buildTestResult } = require('./results');

// ── 視圖 ────────────────────────────────────────────────────────
function towerView(t) {
  return {
    id: t.id, x: t.x, y: t.y, kind: t.kind, level: t.level, owner: t.owner, fresh: t.fresh, kills: t.kills, damage: Math.round(t.damage),
    ...(t.fresh ? { slot: t.slot } : {}),
  };
}

function meView(game, playerId) {
  if (!game.playerIds.includes(playerId)) return null;
  const p = game.players[playerId];
  const fresh = freshOf(p);
  const choosing = !p.out && !p.resolved && !p.pending.length && game.phase === 'build';
  return {
    gold: p.gold,
    quality: p.quality,
    research: p.research,
    wish: p.wish ?? null,
    rerolls: p.rerolls ?? 0,
    livesBought: p.livesBought ?? 0,
    lifeCost: C.lifeCost(game.wave),
    wishCost: C.wishCost(game.wave, Math.min(p.wish?.stacks ?? 0, C.WISH_MAX_STACKS - 1)),
    wishCosts: Array.from({ length: C.WISH_MAX_STACKS }, (_, s) => C.wishCost(game.wave, s)), // 第 1／2／3 層各自的價格
    canUndo: game.phase === 'build' && !p.out && !p.ready && !!p.undo?.length,
    rerollCost: C.rerollCost(p.quality, p.rerolls ?? 0),
    canReroll: game.phase === 'build' && !p.out && p.pending.length === C.GEMS_PER_ROUND,
    out: p.out,
    pending: p.pending,
    resolved: p.resolved,
    ready: p.ready,
    choosing,
    towers: p.towers.map(towerView), // 看別人的地圖時，面板與合成表仍以自己的塔為準
    fresh: fresh.map(t => ({
      id: t.id,
      mergeGain: choosing ? mergeGain(p, t) : 0,
    })),
    recipes: game.phase === 'build' && !p.out ? availableRecipes(game, playerId) : [],
  };
}

// 這位觀看者要看哪張地圖：指定的玩家 > 自己 > 第一位玩家
function resolveWatch(game, viewerId, watchId) {
  // 合作迷宮只有一張圖：不管指定看誰，玩家看到的都是自己的視角（塔與手牌歸自己）
  if (isCoop(game)) return game.playerIds.includes(viewerId) ? viewerId : game.playerIds[0] ?? null;
  if (game.playerIds.includes(watchId)) return watchId;
  if (game.playerIds.includes(viewerId)) return viewerId;
  return game.playerIds[0] ?? null;
}

function buildView(game, viewerId, watchId) {
  const nextWave = game.phase === 'finished' || !game.board ? null : (() => {
    const test = isTestWave(game);
    const number = test ? game.testAt : game.wave + 1;
    const def = test ? C.testWaveDef(game.testAt, game.options.difficulty, game.options.waves) : C.waveDef(number, game.options.waves, game.options.difficulty);
    // 環形接力：每組的數量同單人，血量與護甲依走過的區數與人數換算；首領每區各一隻，傷害測試的巨獸只有一隻
    const n = game.ring ? game.playerIds.length : 1;
    const hpMult = (g) => {
      if (!game.ring) return 1;
      if (C.MONSTERS[g.type].boss) return test ? C.relayTestHpMult(n) :C.RELAY_BOSS_HP_MULT;
      return C.relayGroupHpMult(n);
    };
    const armorMult = g => (!game.ring ? 1 : test && C.MONSTERS[g.type].boss ? C.RELAY_TEST_ARMOR_MULT : C.MONSTERS[g.type].boss ? 1 : C.RELAY_ARMOR_MULT);
    const groups = def.groups.map(g => ({ type: g.type, count: g.count, hp: Math.max(1, Math.round(g.hp * hpMult(g))), armor: Math.round(g.armor * armorMult(g)), trait: g.trait, leak: g.leak }));
    return { number, type: def.type, count: def.count, hp: groups[0].hp, armor: groups[0].armor, groups, test: !!def.test, perZone: !!game.ring && !test };
  })();
  const watching = resolveWatch(game, viewerId, watchId);
  const field = game.players[watching];
  // 單一真人的環形接力：操作的是正在看的那一區
  const actor = actorOf(game, viewerId, watching);

  return {
    phase: game.phase,
    options: game.options,
    wave: game.wave,
    lives: game.lives,
    maxLives: maxLives(game),
    board: game.board,
    watching,
    towers: isCoop(game) ? allTowers(game).map(towerView) : field ? field.towers.map(towerView) : [],
    path: field ? boardOf(game, field).path : [],
    buildEndsAt: game.buildEndsAt,
    serverNow: null, // index.js 填入
    speed: game.speed,
    paused: game.paused,
    nextWave,
    result: game.result,
    testLog: buildTestResult(game), // 已打完的傷害測試紀錄（中途也看得到）
    playerIds: game.playerIds,
    players: Object.fromEntries(game.playerIds.map((id) => {
      const p = game.players[id];
      return [id, {
        quality: p.quality, resolved: p.resolved, ready: p.ready,
        placed: C.GEMS_PER_ROUND - p.pending.length,
        lives: livesPool(game, p).lives, out: p.out, gold: p.gold,
      }];
    })),
    me: viewerId ? relayMe(game, viewerId, actor) : null,
    builders: builderView(game),
    // 合作迷宮 breach：路線上必須打破的牆（建造階段紅色標出預計的突破點）；其他模式與 validate 是 null
    breaches: isBreach(game) ? (game.shared.route?.breaches ?? []).map(({ x, y }) => ({ x, y, tower: game.shared.grid.get(keyOf(x, y))?.kind !== 'stone' })) : null,
    relay: game.ring ? relayView(game, viewerId, watching) : null,
  };
}

// 單一真人操作別區時，「準備」仍是自己那區的狀態（只有自己的區會擋開波）
function relayMe(game, viewerId, actor) {
  const me = meView(game, actor);
  if (me && actor !== viewerId && game.players[viewerId]) me.ready = game.players[viewerId].ready;
  return me && { ...me, zoneId: actor };
}

const flatPath = path => path.flatMap(c => [c.x, c.y]);

// 環形接力的整圈資訊：排版、各區的塔（精簡成陣列）、路線、統計、事件。塔與路線全部都送，前端才畫得出整圈
function relayView(game, viewerId, watching) {
  const { layout, events } = game.ring;
  const zones = game.playerIds.map((id, index) => {
    const p = game.players[id];
    return {
      id, index, bot: p.bot, left: p.left, pathLength: Math.max(0, boardOf(game, p).path.length - 1),
      path: flatPath(boardOf(game, p).path),
      towers: p.towers.map(t => [t.id, t.x, t.y, t.kind, t.level, t.fresh ? 1 : 0, t.kills]),
      stats: R.liveStats(p),
    };
  });
  return {
    n: layout.n,
    layout: {
      size: layout.size, pitch: layout.pitch, bounds: layout.bounds,
      zones: layout.zones.map(z => ({ cx: z.cx, cy: z.cy, origin: z.origin })),
      conveyors: layout.conveyors.map(c => ({ from: c.from, to: c.to, points: c.points, length: c.length, arcFrom: c.arcFrom, arcTo: c.arcTo })),
    },
    zones,
    events: events.slice(-C.RELAY_EVENT_SHOW),
    operateAny: soloRelay(game) && game.humanIds.includes(viewerId), // 單一真人：可以切到任何一區操作
    myZone: game.playerIds.indexOf(game.humanIds.includes(viewerId) ? viewerId : ''),
    watchZone: game.playerIds.indexOf(watching),
    canBossWave: game.phase === 'build' && !isTestWave(game),
  };
}

// 波次快照：每張地圖一份；players 是所有人的摘要，讓看別人地圖時也知道自己的進度
// watched 給定時只組這些玩家的地圖（沒人看的地圖只清掉累積的射擊事件）
function buildFrames(game, watched = null) {
  // 環形接力：整圈只有一份快照，所有人收到同一份
  if (isRelay(game) && game.ring.hub && game.playerIds.every(id => boardOf(game, game.players[id]).sim)) return { ring: R.buildRingFrame(game) };
  if (isCoop(game)) return buildCoopFrames(game, watched);
  const ids = game.playerIds.filter(id => boardOf(game, game.players[id]).sim);
  const players = Object.fromEntries(ids.map((id) => {
    const p = game.players[id];
    const { earned, killed, leaked, done, damage } = boardOf(game, p).sim;
    return [id, { lives: livesPool(game, p).lives, earned, killed, leaked, done, damage: Math.round(damage) }];
  }));
  const frames = {};
  for (const id of ids) {
    const { sim } = boardOf(game, game.players[id]);
    if (watched && !watched.has(id)) {
      sim.shots = [];
      continue;
    }
    frames[id] = { owner: id, wave: sim.wave, total: sim.def.count + sim.splits, players, sk: sim.noSkills ? null : skillCooldowns(sim), ...buildSimFrame(sim) };
  }
  return frames;
}

// 合作迷宮：全隊一份快照，每位玩家收到同一份（沒人在看時只清掉累積的射擊事件）
function buildCoopFrames(game, watched) {
  const { sim } = game.shared;
  if (!sim) return {};
  const ids = game.playerIds;
  if (watched && !ids.some(id => watched.has(id))) {
    sim.shots = [];
    return {};
  }
  const players = Object.fromEntries(ids.map(id => [id, {
    lives: game.lives, earned: sim.earnedBy[id] ?? 0, killed: sim.killed, leaked: sim.leaked, done: sim.done, damage: Math.round(sim.damage),
  }]));
  const frame = { owner: ids[0], wave: sim.wave, total: sim.def.count + sim.splits, players, sk: sim.noSkills ? null : skillCooldowns(sim), ...buildSimFrame(sim) };
  return Object.fromEntries(ids.map(id => [id, frame]));
}

module.exports = {
  resolveWatch, buildView, buildFrames,
};
