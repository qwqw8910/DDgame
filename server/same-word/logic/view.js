'use strict';

// 每人專屬視圖：只回傳該觀看者有權看到的內容（書寫階段絕不下發別人的詞）

const { CONVERGE_MAX, participantsOf, totalScoredRounds } = require('./core');
const { pairStats, relayStory } = require('./result');
const { nextStep } = require('./prompts');
const { relayWriter, turnsUntil } = require('./relay');

function relayView(game, viewerId) {
  const r = game.relay;
  const writerId = relayWriter(game);
  const v = {
    theme: r.theme,
    order: r.order,
    total: r.total,
    done: r.segments.length,
    writerId,
    turnEndsAt: r.turnEndsAt,
    voteEndsAt: r.voteEndsAt,
    // 每一段是誰、有沒有卡住：接句中也公開（看得到進度），但不公開內容
    turns: r.segments.map(s => ({ by: s.by, timeout: s.timeout })),
  };
  if (game.phase === 'relay') {
    // 只有輪到的人看得到上一段；往回找最近一段沒卡住的
    const prev = [...r.segments].reverse().find(s => !s.timeout);
    v.prev = writerId === viewerId ? (prev?.text ?? null) : null;
    v.turnsUntilMe = turnsUntil(game, viewerId);
    v.mySegments = r.segments.filter(s => s.by === viewerId && !s.timeout).map(s => s.text);
  } else {
    v.segments = r.segments.map(s => ({ by: s.by, text: s.text, timeout: s.timeout }));
    v.story = relayStory(r.segments);
    v.myVotes = r.votes[viewerId] ?? {};
    // 投票中不公開票數（避免跟風），只公開投過票的人數（只計在場參與者）與總人數
    const present = new Set(participantsOf(game));
    v.voters = Object.entries(r.votes).filter(([id, m]) => present.has(id) && Object.keys(m).length).length;
    v.voterTotal = present.size;
  }
  return v;
}

function buildView(game, viewerId) {
  const view = {
    phase: game.phase,
    options: game.options,
    round: game.round,
    kind: game.kind,
    prompt: game.prompt,
    promptIndex: game.promptIndex,
    promptTotal: totalScoredRounds(game),
    attempt: game.attempt,
    convergeMax: CONVERGE_MAX,
    roundEndsAt: game.roundEndsAt,
    autoNextAt: game.autoNextAt,
    activeIds: game.activeIds,
    leftIds: game.leftIds,
    scores: game.scores,
    converge: game.converge,
    // 已揭曉的輪次才有詞；反應只下發每個詞收到的個數，不公開是誰貼的
    rounds: game.rounds.map(r => ({
      kind: r.kind, prompt: r.prompt, attempt: r.attempt,
      words: r.words, groups: r.groups, allSame: r.allSame, points: r.points, lone: r.lone,
      reactions: reactionTotals(r),
    })),
    pairs: pairStats(game).map(p => ({ a: p.a, b: p.b, count: p.count, value: p.value, tierId: p.tierId })),
    result: game.result,
  };
  if (game.relay) view.relay = relayView(game, viewerId);
  if (game.phase === 'writing') {
    // 只下發「誰已送出」與自己的詞；不下發送出時間
    view.submitted = Object.fromEntries(participantsOf(game).map(id => [id, id in game.pending]));
    view.myWord = game.pending[viewerId] ?? null;
  }
  if (game.phase === 'revealed') {
    view.nextStep = nextStep(game);
    view.myReactions = game.rounds[game.rounds.length - 1].reactions[viewerId] ?? {};
  }
  return view;
}

// { targetId: { '🤣': 2, ... } }
function reactionTotals(round) {
  const m = {};
  for (const mine of Object.values(round.reactions)) {
    for (const [target, e] of Object.entries(mine)) {
      m[target] ??= {};
      m[target][e] = (m[target][e] ?? 0) + 1;
    }
  }
  return m;
}

module.exports = { buildView };
