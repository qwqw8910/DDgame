'use strict';

// 狼人殺遊戲邏輯：夜晚結算與預測計分

const { config, ms } = require('./rules');
const { roleOf, kill } = require('./seats');

// 夜晚結算（見 docs/werewolf-spec.md 4.3）
function resolveNight(game, now) {
  const n = game.night;
  const deaths = [];
  const attacked = n.wolfTarget;
  if (attacked) {
    const guarded = n.guardTarget === attacked;
    const saved = n.witchSave;
    // 同守同救（奶穿）→ 死亡
    const dies = (guarded && saved) || (!guarded && !saved);
    if (dies) deaths.push({ id: attacked, cause: 'wolves' });
  }
  if (n.witchSave) game.witch.antidote = false;
  if (n.witchPoison) {
    game.witch.poison = false;
    const existing = deaths.find(d => d.id === n.witchPoison);
    if (existing) existing.cause = 'poison'; // 被刀又被毒：視為被毒（不能開槍）
    else deaths.push({ id: n.witchPoison, cause: 'poison' });
  }
  game.lastGuard = n.guardTarget; // 沒守人 → 重置，隔天可守任何人

  // 夜間預測計分：猜中「今晚有人出局」的名單內任一人就算中（死者名單此時尚未公布，結算後才算）
  const deadIds = new Set(deaths.map(d => d.id));
  for (const [pid, targetId] of Object.entries(n.guesses ?? {})) {
    const st = (game.guessStats[pid] ??= { hits: 0, total: 0 });
    const hit = deadIds.has(targetId);
    st.total += 1;
    if (hit) st.hits += 1;
    game.guessLast[pid] = { round: game.round, targetId, hit };
  }

  const order = new Map(game.seats.map((s, i) => [s.id, i]));
  deaths.sort((a, b) => order.get(a.id) - order.get(b.id));
  for (const d of deaths) kill(game, d.id, d.cause);

  game.log.push({
    t: 'night', round: game.round,
    guard: n.guardTarget, wolfMarks: { ...n.marks }, wolfTarget: n.wolfTarget,
    witchSave: n.witchSave, witchPoison: n.witchPoison,
    seer: n.seerTarget ? { targetId: n.seerTarget, isWolf: roleOf(game, n.seerTarget) === 'wolf' } : null,
    deaths: deaths.map(d => ({ ...d })),
  });

  game.dawn = { deaths };
  game.night = null;
  game.queue = [];
  for (const d of deaths) {
    if (game.round <= config.lastWordsNight) game.queue.push({ type: 'lastwords', id: d.id });
    if (d.cause === 'wolves' && roleOf(game, d.id) === 'hunter') game.queue.push({ type: 'hunter', id: d.id });
  }
  game.after = 'speak';
  game.phase = 'dawn';
  game.endsAt = now + ms(config.dawnSeconds);
}

module.exports = {
  resolveNight,
};
