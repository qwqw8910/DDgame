'use strict';

// ================================================================
//  月夜村莊 — 結算趣味獎項（純函式）
//  只在 finish 呼叫：用到的身份、夜晚紀錄、查驗紀錄在結算時本來就全部公開。
//  沒有人符合條件的獎項不頒。
// ================================================================

const award = (id, icon, title, desc, playerIds) => ({ id, icon, title, desc, playerIds });

// roles：gameLogic 的 ROLES（取陣營用）
function computeAwards(game, roles) {
  const awards = [];
  const nights = game.log.filter(e => e.t === 'night');
  const isGood = id => roles[game.seats.find(s => s.id === id)?.role]?.team === 'good';

  // 天選之人：被守衛成功擋下狼刀最多次（同守同救、又被毒死的不算成功）
  const guarded = {};
  for (const n of nights) {
    if (!n.guard || n.guard !== n.wolfTarget || n.witchSave || n.witchPoison === n.guard) continue;
    guarded[n.guard] = (guarded[n.guard] ?? 0) + 1;
  }
  const most = Math.max(0, ...Object.values(guarded));
  if (most > 0) {
    awards.push(award('chosen-one', '🛡️', '天選之人', `被守衛從狼爪下救回 ${most} 次`,
      Object.keys(guarded).filter(id => guarded[id] === most)));
  }

  // 孤狼：結算時只剩一匹狼還活著
  const wolves = game.seats.filter(s => s.role === 'wolf');
  const aliveWolves = wolves.filter(s => s.alive);
  if (wolves.length > 1 && aliveWolves.length === 1) {
    awards.push(award('lone-wolf', '🐺', '孤狼', '同伴都倒下了，撐到最後的那匹狼', [aliveWolves[0].id]));
  }

  // 神預言家：查出最多匹不同的狼
  const found = Object.entries(game.seerLog)
    .map(([id, log]) => ({ id, n: new Set(log.filter(x => x.isWolf).map(x => x.targetId)).size }));
  const best = Math.max(0, ...found.map(f => f.n));
  if (best > 0) {
    awards.push(award('true-seer', '🔮', '神預言家', `親手查出 ${best} 匹狼`,
      found.filter(f => f.n === best).map(f => f.id)));
  }

  // 冤魂：第一晚就出局的好人
  const ghosts = (nights.find(n => n.round === 1)?.deaths ?? []).map(d => d.id).filter(isGood);
  if (ghosts.length) {
    awards.push(award('poor-soul', '👻', '冤魂', '第一晚就出局，什麼都還沒說', ghosts));
  }

  return awards;
}

module.exports = { computeAwards };
