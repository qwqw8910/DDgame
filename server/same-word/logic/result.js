'use strict';

// 結算榜：兩兩默契、題目／接龍結算、接句獎項，以及收尾 finishGame

const {
  TOP_PAIRS, stableHash, tierForValue, pairKey, topCount, participantsOf, isRelay,
} = require('./core');

// 每一對玩家的同詞次數與比例；預設不含已離場者
function pairStats(game, { includeLeft = false } = {}) {
  const ids = includeLeft ? game.activeIds : participantsOf(game);
  const total = game.promptsDone;
  const out = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const key = pairKey(ids[i], ids[j]);
      const count = game.matches[key] ?? 0;
      const value = total ? Math.round((count / total) * 100) : 0;
      out.push({ a: ids[i], b: ids[j], key, count, total, value, tierId: tierForValue(value).id });
    }
  }
  return out;
}

function finishGame(game, endReason) {
  game.pending = {};
  game.roundEndsAt = null;
  game.autoNextAt = null;
  if (game.relay) { game.relay.turnEndsAt = null; game.relay.voteEndsAt = null; }
  game.phase = 'finished';
  game.result = isRelay(game) ? buildRelayResult(game, endReason) : buildResult(game, endReason);
}

function reactionCounts(rounds, emoji) {
  const m = {};
  for (const r of rounds) {
    for (const mine of Object.values(r.reactions)) {
      for (const [target, e] of Object.entries(mine)) if (e === emoji) m[target] = (m[target] ?? 0) + 1;
    }
  }
  return m;
}

function buildResult(game, endReason) {
  const ids = participantsOf(game);
  const stats = pairStats(game);
  const hashOf = p => stableHash(p.key);

  // 🏆 排行：分數高者在前；同分依固定雜湊，排序可重現。winners 為並列第一
  const ranking = [...ids].sort((x, y) => (game.scores[y] - game.scores[x]) || (stableHash(x) - stableHash(y)));
  const topScore = ranking.length ? game.scores[ranking[0]] : 0;
  const winners = topScore > 0 ? ranking.filter(id => game.scores[id] === topScore) : [];

  // 💘 最佳拍檔：同詞比例最高者（須 > 0，可並列），最多列 TOP_PAIRS 組
  const bestValue = Math.max(0, ...stats.map(p => p.value));
  const bestPairs = bestValue > 0
    ? stats.filter(p => p.value === bestValue).sort((x, y) => hashOf(x) - hashOf(y)).slice(0, TOP_PAIRS)
    : [];

  // 💔 頭號死對頭：比例最低者，依雙方總同詞數（少者較糟）再固定雜湊；2 人局或沒有高低差時不列
  const matchTotal = {};
  for (const id of ids) matchTotal[id] = 0;
  for (const p of stats) { matchTotal[p.a] += p.count; matchTotal[p.b] += p.count; }
  const worstPairs = ids.length <= 2 ? [] : stats
    .filter(p => p.value < bestValue)
    .sort((x, y) => (x.value - y.value) || ((matchTotal[x.a] + matchTotal[x.b]) - (matchTotal[y.a] + matchTotal[y.b])) || (hashOf(x) - hashOf(y)))
    .slice(0, TOP_PAIRS);

  // 📊 個人默契指數：與所有他人同詞比例的平均
  const chemistry = {};
  for (const id of ids) {
    const mine = stats.filter(p => p.a === id || p.b === id);
    chemistry[id] = mine.length ? Math.round(mine.reduce((s, p) => s + p.value, 0) / mine.length) : 0;
  }

  const pairOut = p => ({ a: p.a, b: p.b, count: p.count, total: p.total, value: p.value, tierId: p.tierId });
  return {
    endReason,
    scores: Object.fromEntries(ids.map(id => [id, game.scores[id] ?? 0])),
    ranking,
    winners,
    converge: game.converge,
    unique: topCount(game.lones, ids),
    laugh: topCount(reactionCounts(game.rounds, '🤣'), ids),
    bestPairs: bestPairs.map(pairOut),
    worstPairs: worstPairs.map(pairOut),
    chemistry,
    matrix: game.promptsDone ? stats.map(pairOut) : [], // 0 題時沒有默契資料
    promptsDone: game.promptsDone,
    mode: game.options.mode,
    allSameAt: game.allSameAt,
    leftIds: [...game.leftIds],
  };
}

// 整段話（卡住的段落跳過）
const relayStory = segments => segments.filter(s => !s.timeout).map(s => s.text).join('');

function buildRelayResult(game, endReason) {
  const r = game.relay;
  const ids = participantsOf(game);
  const segments = r.segments.map(s => ({ by: s.by, text: s.text, timeout: s.timeout, ms: s.ms, up: 0, poop: 0 }));
  for (const mine of Object.values(r.votes)) {
    for (const [i, v] of Object.entries(mine)) if (segments[i]) segments[i][v] += 1;
  }

  const sum = key => {
    const m = {};
    for (const s of segments) if (!s.timeout) m[s.by] = (m[s.by] ?? 0) + s[key];
    return m;
  };
  const stuck = {};
  for (const s of segments) if (s.timeout) stuck[s.by] = (stuck[s.by] ?? 0) + 1;

  // ⚡ 閃電手：平均反應時間最短（至少接成一段）
  const times = {};
  for (const s of segments) if (!s.timeout) (times[s.by] ??= []).push(s.ms);
  let fastest = null;
  for (const id of ids) {
    if (!times[id]) continue;
    const ms = Math.round(times[id].reduce((a, b) => a + b, 0) / times[id].length);
    if (!fastest || ms < fastest.ms) fastest = { playerIds: [id], ms };
    else if (ms === fastest.ms) fastest.playerIds.push(id);
  }

  // 單段票數最多的段落（須 > 0，可並列）
  const topSegments = key => {
    const max = Math.max(0, ...segments.map(s => s[key]));
    return max ? segments.flatMap((s, i) => (s[key] === max ? [i] : [])) : [];
  };

  // 全員並列就不頒（等於沒有分出高下）
  const award = top => (top && ids.length > 1 && top.playerIds.length === ids.length ? null : top);

  return {
    mode: 'relay',
    endReason,
    theme: r.theme,
    story: relayStory(r.segments),
    segments,
    total: r.total,
    best: award(topCount(sum('up'), ids)),
    poop: award(topCount(sum('poop'), ids)),
    stuck: award(topCount(stuck, ids)),
    fastest: award(fastest),
    bestSegments: topSegments('up'),
    poopSegments: topSegments('poop'),
    leftIds: [...game.leftIds],
  };
}

module.exports = { pairStats, finishGame, buildResult, relayStory };
