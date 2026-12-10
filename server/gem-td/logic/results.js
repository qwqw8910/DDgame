'use strict';

// gem-td 遊戲邏輯：結算與紀錄

const C = require('../config');
const R = require('../relay');
const { findFullPath } = require('../pathing');
const { score } = require('../leaderboard');
const { boardOf, isCoop, isTeam, isRelay, isTestWave, isEndless, isLastWave } = require('./util');

// 每個獎項取數值最大的玩家；全部都是 0 就沒有人得獎
function awardOf(scores, pick) {
  let best = null;
  for (const s of scores) {
    const value = pick(s);
    if (value > 0 && (!best || value > best.value)) best = { id: s.id, value };
  }
  return best;
}

// 每場傷害測試一份排行，多場時再加一份總傷害榜
function buildTestResult(game) {
  const ats = [...new Set(game.playerIds.flatMap(id => game.players[id].stats.tests.map(t => t.at)))].sort((x, y) => x - y);
  if (!ats.length) return null;
  const rounds = ats.map((at) => {
    const rows = game.playerIds
      .map(id => ({ id, ...game.players[id].stats.tests.find(t => t.at === at) }))
      .filter(r => r.at === at)
      .sort((x, y) => y.damage - x.damage);
    // 環形接力：一隻巨獸繞完整圈，各區傷害加總才是隊伍成績
    const team = isRelay(game)
      ? { damage: rows.reduce((n, r) => n + r.damage, 0), killed: rows.some(r => r.killed), seconds: rows.find(r => r.killed)?.seconds ?? null }
      : null;
    return { at, maxHp: rows[0].maxHp, rows, ...(team ? { team } : {}) };
  });
  const totals = rounds.length > 1
    ? game.playerIds
      .map(id => ({ id, damage: game.players[id].stats.tests.reduce((n, t) => n + t.damage, 0), kills: game.players[id].stats.tests.filter(t => t.killed).length }))
      .sort((x, y) => y.damage - x.damage)
    : null;
  return { rounds, totals };
}

function buildResult(game, winnerIds) {
  const scores = game.playerIds.map((id) => {
    const p = game.players[id];
    return {
      id,
      lives: p.lives,
      out: p.out,
      outWave: p.outWave,
      kills: p.towers.reduce((n, t) => n + t.kills, 0),
      damage: Math.round(p.towers.reduce((n, t) => n + t.damage, 0)),
      leaked: isCoop(game) ? game.shared.leaked : p.stats.leaked,
      gold: p.gold,
      peakGold: p.stats.peakGold,
      lifeBought: p.stats.lifeBought,
      // 合作迷宮的貢獻：入帳的擊殺金累計、場上的塔數（不含餅乾牆）；其他模式的結算內容不變
      ...(isCoop(game) ? { killGold: p.stats.killGold, towers: p.towers.filter(t => t.kind !== 'stone').length } : {}),
    };
  }).sort((a, b) => (isTeam(game) ? 0 : b.lives - a.lives || b.outWave - a.outWave) || b.damage - a.damage);
  const top = game.playerIds
    .flatMap(id => game.players[id].towers)
    .reduce((a, t) => (!a || t.damage > a.damage ? t : a), null);
  return {
    win: winnerIds.length > 0,
    winnerIds,
    versus: !isTeam(game) && game.startCount > 1,
    wave: game.wave,
    lives: isTeam(game) ? game.lives : Math.max(0, ...game.playerIds.map(id => game.players[id].lives)),
    scores,
    topTower: top && top.damage > 0
      ? { kind: top.kind, level: top.level, owner: top.owner, kills: top.kills, damage: Math.round(top.damage) }
      : null,
    awards: {
      saver: awardOf(scores, s => s.peakGold),
      leaker: awardOf(scores, s => s.leaked),
      killer: awardOf(scores, s => s.kills),
      dealer: awardOf(scores, s => s.damage),
      lifeBuyer: awardOf(scores, s => s.lifeBought),
      perfectIds: game.wave > 0 ? scores.filter(s => s.leaked === 0).map(s => s.id) : [],
    },
    test: buildTestResult(game),
    ...(isRelay(game) ? { relay: { zones: relayZoneRows(game) } } : {}),
  };
}

// 分區統計表：每區一列（累計到目前這一波）
function relayZoneRows(game) {
  return game.playerIds.map((id, index) => {
    const p = game.players[id];
    return { id, index, bot: p.bot, left: p.left, pathLength: Math.max(0, boardOf(game, p).path.length - 1), ...R.liveStats(p) };
  });
}

// 把這一波的成績記到玩家身上；同一張 sim 只記一次
function bankWave(game) {
  const testWave = isTestWave(game);
  for (const id of game.playerIds) {
    const p = game.players[id];
    const { sim } = boardOf(game, p);
    if (!sim || sim.banked) continue;
    sim.banked = true;
    for (const sid of C.SKILL_IDS) p.skillCd[sid] = Math.max(0, p.skillCd[sid] - 1);
    if (testWave) {
      // 環形接力：巨獸血量與是否擊倒都是整隊的，每區只記自己打出的傷害
      const sims = isRelay(game) ? game.playerIds.map(pid => boardOf(game, game.players[pid]).sim) : [sim];
      const downAt = sims.map(s => s.bossDownAt).filter(t => t !== null);
      p.stats.tests.push({
        at: game.testAt,
        damage: Math.round(sim.damage),
        maxHp: isRelay(game) ? sims[0].def.hp : sim.def.hp,
        killed: downAt.length > 0,
        seconds: downAt.length ? Math.round(Math.min(...downAt) * 10) / 10 : null,
        escaped: sim.leaked > 0,
      });
    } else {
      if (isCoop(game)) game.shared.leaked += sim.leaked;
      else p.stats.leaked += sim.leaked;
      if (isRelay(game)) R.bankStats(p, sim);
    }
  }
}

// 環形接力：一波打完，把各區的傳遞與補救寫進事件紀錄（每一波只寫一次）
function recordRelayEvents(game) {
  if (!isRelay(game)) return;
  const sims = game.playerIds.map(id => boardOf(game, game.players[id]).sim);
  if (sims.some(s => !s)) return;
  const test = isTestWave(game);
  const label = test ? game.testAt : game.wave + 1;
  const key = `${label}/${test}/${game.devBoss}/${game.wave}`;
  if (game.ring.eventsFor === key) return;
  game.ring.eventsFor = key;
  R.recordWaveEvents(game.ring, sims, label, { test });
}

function finishGame(game, winnerIds) {
  bankWave(game);
  game.phase = 'finished';
  game.buildEndsAt = null;
  for (const id of game.playerIds) boardOf(game, game.players[id]).sim = null;
  game.finishedAt = Date.now();
  game.result = buildResult(game, winnerIds);
  game.records = buildRecords(game, winnerIds); // 給排行榜用，不送給前端
  // 結算畫面顯示的本局分數：跟榜上同一個算法；不列榜的局（中途結束、測試功能、合作迷宮）是空的
  game.result.rankScores = Object.fromEntries(game.records.map(r => [r.playerId,
    score({ reached_wave: r.reachedWave, damage_ratio: r.damageRatio, difficulty: r.difficulty })]));
  game.playtest = isCoop(game) ? buildPlaytestRecord(game, winnerIds) : null; // 合作迷宮試玩紀錄，index.js 寫檔
}

// 合作迷宮試玩紀錄（一局一筆，純資料可直接 JSON.stringify）。不含暱稱與帳號，玩家用 P1、P2… 代號。
// 完成率 = 到達波數 ÷ 設定波數（無盡局是 null）。拆牆分「拆自己放的」與「拆別人放的」
function buildPlaytestRecord(game, winnerIds) {
  const st = game.shared.stats;
  const { waves, difficulty, buildMode } = game.options;
  const endless = isEndless(game);
  const reached = Math.min(game.wave, endless ? game.wave : waves);
  const humans = game.humanIds;
  return {
    schema: 1,
    mode: 'coop',
    finishedAt: new Date(game.finishedAt).toISOString(),
    seconds: Math.max(0, Math.round((game.finishedAt - game.startedAt - (game.pausedMs ?? 0)) / 1000)),
    aborted: !!game.aborted,
    players: humans.length,
    board: { name: game.board.mapName, width: game.board.width, height: game.board.height },
    options: { waves: endless ? null : waves, difficulty, buildMode, blockPolicy: C.COOP.blockPolicy },
    win: winnerIds.length > 0,
    wave: reached,
    completion: endless ? null : Math.round((reached / waves) * 1000) / 1000,
    livesLeft: game.lives,
    blocked: st.blocked,
    cellTaken: st.cellTaken,
    cancels: st.cancels,
    replaced: st.replaced,
    rejected: st.rejected,
    demolishes: st.demolishes,
    demolishOwn: humans.reduce((n, id) => n + (st.byPlayer[id]?.demolishOwn ?? 0), 0),
    demolishOthers: humans.reduce((n, id) => n + (st.byPlayer[id]?.demolishOthers ?? 0), 0),
    wallsBroken: st.wallsBroken,
    towersBroken: st.towersBroken,
    byPlayer: humans.map((id, i) => ({
      player: `P${i + 1}`,
      left: game.players[id].left,
      cellTaken: st.byPlayer[id]?.cellTaken ?? 0,
      cancels: st.byPlayer[id]?.cancels ?? 0,
      demolishOwn: st.byPlayer[id]?.demolishOwn ?? 0,
      demolishOthers: st.byPlayer[id]?.demolishOthers ?? 0,
    })),
  };
}

// 排行榜紀錄：每位玩家一筆。到達波數 = 實際打到（或倒下）的那一波；通關 = 撐過最後一波且沒出局（無盡沒有通關）
// 傷害取這局所有傷害測試中「傷害 ÷ 巨獸血量」最高的一場（最多 100%），finalDamage 是那一場的傷害
// 空地圖的最短路徑（起點→各路徑點→終點）：不同地圖的路徑長度要除以它才能比
function basePathLength(game) {
  const path = findFullPath(game.board, () => false);
  return path ? path.length - 1 : null;
}

function buildRecords(game, winnerIds) {
  if (game.aborted || game.tainted || !game.startedAt || isCoop(game)) return [];
  const { waves, difficulty, livesMode } = game.options;
  const endless = isEndless(game);
  const lastCleared = isLastWave(game);
  const seconds = Math.max(0, Math.round((game.finishedAt - game.startedAt - game.pausedMs) / 1000));
  const basePath = basePathLength(game);
  if (game.options.mode === 'relay') return buildRelayRecords(game, winnerIds, { waves, difficulty, endless, lastCleared, seconds, basePath });
  return game.playerIds.map((id) => {
    const p = game.players[id];
    const cleared = lastCleared && !p.out && (isTeam(game) ? winnerIds.length > 0 : true);
    const reached = p.out ? p.outWave : game.wave + 1;
    const best = p.stats.tests.reduce((a, t) => {
      const ratio = t.maxHp > 0 ? Math.min(1, t.damage / t.maxHp) : 0;
      return !a || ratio > a.ratio ? { ratio, test: t } : a;
    }, null);
    return {
      playerId: id,
      waves,
      difficulty,
      livesMode,
      playerCount: game.startCount,
      reachedWave: cleared ? waves : endless ? reached : Math.min(waves, reached),
      cleared,
      clearSeconds: cleared ? seconds : null,
      finalDamage: best ? best.test.damage : null,
      finalKilled: best ? best.test.killed : null,
      damageRatio: best ? Math.round(best.ratio * 10000) / 10000 : null,
      maxPathLen: p.stats.maxPath || null,
      basePathLen: basePath,
    };
  });
}

// 環形接力的成績是整隊的：每位在場的真人一筆，內容相同；1～6 區合成一個榜（zones 欄位標示幾區）
function buildRelayRecords(game, winnerIds, { waves, difficulty, endless, lastCleared, seconds, basePath }) {
  const cleared = lastCleared && winnerIds.length > 0;
  const reached = game.wave + 1;
  const best = (buildTestResult(game)?.rounds ?? []).reduce((a, r) => {
    const ratio = r.maxHp > 0 ? Math.min(1, r.team.damage / r.maxHp) : 0;
    return !a || ratio > a.ratio ? { ratio, round: r } : a;
  }, null);
  const zones = game.playerIds.length;
  return game.humanIds.filter(id => !game.players[id].left).map(id => ({
    playerId: id,
    mode: 'relay',
    zones,
    waves,
    difficulty,
    livesMode: 'team',
    playerCount: game.humanIds.length,
    reachedWave: cleared ? waves : endless ? reached : Math.min(waves, reached),
    cleared,
    clearSeconds: cleared ? seconds : null,
    finalDamage: best ? best.round.team.damage : null,
    finalKilled: best ? best.round.team.killed : null,
    damageRatio: best ? Math.round(best.ratio * 10000) / 10000 : null,
    maxPathLen: game.players[id].stats.maxPath || null, // 該玩家自己那一區
    basePathLen: basePath,
  }));
}

module.exports = {
  buildTestResult, bankWave, recordRelayEvents, finishGame, buildRecords,
};
