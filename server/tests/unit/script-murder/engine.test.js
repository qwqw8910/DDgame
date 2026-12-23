'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../../script-murder/engine');
const S = require('../../../script-murder/scripts');

const PIDS = ['p1', 'p2', 'p3', 'p4', 'p5'];

// 固定分配：依劇本角色順序 A, B, C, D, DET → p1..p5（rng 回傳接近 1 讓洗牌不動）
function started(now = 0) {
  const g = E.createGame();
  E.startGame(g, PIDS, now, () => 0.999);
  return g;
}
const pidOf = (g, roleId) => g.playerOf[roleId];

// 推進到第 n 幕的指定步驟
function goto(g, act, step, now = 0) {
  if (g.phase === 'reading') E.advance(g, now);
  while (!(g.actIndex === act && g.step === step)) E.advance(g, now);
  return g;
}

test('劇本驗證：辦公室謀殺案通過，壞劇本會被擋', () => {
  assert.ok(S.getScript('office-murder'));
  assert.equal(S.catalog()[0].players, 5);
  const bad = JSON.parse(JSON.stringify(S.getScript('office-murder')));
  bad.roles[0].faction = 'killer';
  assert.throws(() => S.validate(bad), /恰好一名兇手/);
  const bad2 = JSON.parse(JSON.stringify(S.getScript('office-murder')));
  bad2.clues[3].location = 'nowhere';
  assert.throws(() => S.validate(bad2), /不存在的地點/);
});

test('公開劇本資料不含陣營、手冊、線索與真相', () => {
  const pub = S.publicScript(S.getScript('office-murder'));
  const json = JSON.stringify(pub);
  assert.ok(!json.includes('killer'));
  assert.ok(!json.includes('mustSay'));
  assert.ok(!json.includes('勒索'));
  assert.equal(pub.roles.find(r => r.id === 'DET').detective, true);
});

test('開局：人數必須等於劇本人數，角色一人一個', () => {
  const g = E.createGame();
  assert.throws(() => E.startGame(g, ['a', 'b']), { code: 'PLAYER_COUNT' });
  E.startGame(g, PIDS, 0, Math.random);
  assert.equal(g.phase, 'reading');
  assert.deepEqual(new Set(Object.values(g.roleOf)), new Set(['A', 'B', 'C', 'D', 'DET']));
});

test('流程：序幕沒有搜證與投票，第一幕 brief → search → discuss → poll，最後一幕之後是最終投票', () => {
  const g = started();
  E.advance(g, 0);
  assert.deepEqual([g.phase, g.actIndex, g.step], ['act', 0, 'brief']);
  E.advance(g, 0);
  assert.equal(g.step, 'discuss');
  E.advance(g, 0);
  assert.deepEqual([g.actIndex, g.step], [1, 'brief']);
  for (const s of ['search', 'discuss', 'poll']) { E.advance(g, 0); assert.equal(g.step, s); }
  goto(g, 4, 'discuss');
  E.advance(g, 0);
  assert.equal(g.phase, 'vote');
});

test('計時：搜證與討論有截止時間，延長會往後加', () => {
  const g = goto(started(), 1, 'search', 1000);
  assert.equal(g.endsAt, 1000 + 300 * 1000);
  E.extend(g, 2000);
  assert.equal(g.endsAt, 1000 + 300 * 1000 + 120 * 1000);
  E.advance(g, 0);
  assert.equal(g.step, 'discuss');
  E.advance(g, 0);
  assert.throws(() => E.extend(g, 0), { code: 'BAD_PHASE' });
});

test('準備：只算在線玩家', () => {
  const g = started();
  E.setReady(g, 'p1', true);
  E.setReady(g, 'p2', true);
  assert.equal(E.allReady(g, ['p1', 'p2', 'p3']), false);
  assert.equal(E.allReady(g, ['p1', 'p2']), true);
  assert.equal(E.allReady(g, []), false);
});

test('搜證：扣點、被拿走、點數用完、地點與幕次限制', () => {
  const g = goto(started(), 1, 'search');
  const a = pidOf(g, 'A');
  const b = pidOf(g, 'B');
  assert.equal(g.points[pidOf(g, 'DET')], 3);
  E.searchClue(g, a, 'L1');
  assert.equal(g.points[a], 1);
  assert.throws(() => E.searchClue(g, b, 'L1'), { code: 'TAKEN' });
  assert.throws(() => E.searchClue(g, a, 'L6'), { code: 'NO_CLUE' });   // 第二幕的地點
  assert.throws(() => E.searchClue(g, a, 'L3'), { code: 'NO_CLUE' });   // 深入卡不能直接翻
  assert.throws(() => E.searchClue(g, a, 'P2'), { code: 'NO_CLUE' });   // 公開卡不能翻
  E.searchClue(g, a, 'L2');
  assert.throws(() => E.searchClue(g, a, 'L4'), { code: 'NO_POINTS' });
});

test('深入調查：要先看得到母卡；子卡的幕次沒到不能查；公開後別人也能深入', () => {
  const g = goto(started(), 1, 'search');
  const a = pidOf(g, 'A');
  const b = pidOf(g, 'B');
  E.searchClue(g, a, 'L5');
  assert.throws(() => E.deepClue(g, b, 'L5'), { code: 'NO_CLUE' });
  assert.throws(() => E.deepClue(g, a, 'L5'), { code: 'TOO_EARLY' });  // L5D 是第二幕
  E.searchClue(g, a, 'L2');
  E.revealClue(g, a, 'L2');
  E.deepClue(g, b, 'L2');
  assert.equal(g.clues.L3.owner, b);
  assert.throws(() => E.deepClue(g, b, 'L2'), { code: 'TAKEN' });
  goto(g, 2, 'search');
  E.deepClue(g, a, 'L5');
  assert.equal(g.clues.L5D.owner, a);
});

test('私發線索：第二幕開始時偵探拿到 D2；公開卡每幕自動公開', () => {
  const g = goto(started(), 1, 'brief');
  assert.equal(g.clues.P1.public, true);
  assert.equal(g.clues.D2, undefined);
  goto(g, 2, 'brief');
  assert.equal(g.clues.D2.owner, pidOf(g, 'DET'));
  assert.equal(g.clues.D2.public, false);
});

test('公開線索：只有持有者能公開，且不可重複', () => {
  const g = goto(started(), 1, 'search');
  const a = pidOf(g, 'A');
  E.searchClue(g, a, 'L1');
  assert.throws(() => E.revealClue(g, pidOf(g, 'B'), 'L1'), { code: 'NOT_OWNER' });
  E.revealClue(g, a, 'L1');
  assert.throws(() => E.revealClue(g, a, 'L1'), { code: 'ALREADY_PUBLIC' });
});

test('階段投票：只能投嫌疑人、只在 poll 步驟', () => {
  const g = goto(started(), 1, 'discuss');
  assert.throws(() => E.castPoll(g, 'p1', 'A'), { code: 'BAD_PHASE' });
  E.advance(g, 0);
  assert.throws(() => E.castPoll(g, 'p1', 'DET'), { code: 'BAD_TARGET' });
  E.castPoll(g, 'p1', 'D');
  assert.equal(E.allVoted(g, PIDS, g.polls[1]), false);
  for (const p of PIDS) E.castPoll(g, p, 'D');
  assert.equal(E.allVoted(g, PIDS, g.polls[1]), true);
});

function toVote() {
  const g = started();
  E.advance(g, 0);
  while (g.phase !== 'vote') E.advance(g, 0);
  return g;
}

test('最終投票：偵探 2 票；投中兇手好人勝', () => {
  const g = toVote();
  E.castVote(g, pidOf(g, 'DET'), 'C');   // 2 票
  E.castVote(g, pidOf(g, 'A'), 'C');
  E.castVote(g, pidOf(g, 'B'), 'D');
  E.castVote(g, pidOf(g, 'C'), 'A');
  E.castVote(g, pidOf(g, 'D'), 'A');
  E.advance(g, 0);
  assert.equal(g.phase, 'reveal');
  assert.equal(g.result.tally.C, 3);
  assert.equal(g.result.winner, 'good');
  assert.deepEqual(new Set(E.winnerIds(g)), new Set(['A', 'B', 'D', 'DET'].map(r => pidOf(g, r))));
});

test('最終投票：平票算兇手勝；沒人投票也是兇手勝', () => {
  const g = toVote();
  E.castVote(g, pidOf(g, 'DET'), 'C');   // C 2 票
  E.castVote(g, pidOf(g, 'C'), 'A');
  E.castVote(g, pidOf(g, 'D'), 'A');     // A 2 票
  E.advance(g, 0);
  assert.equal(g.result.tie, true);
  assert.equal(g.result.winner, 'killer');
  assert.deepEqual(E.winnerIds(g), [pidOf(g, 'C')]);

  const g2 = toVote();
  E.advance(g2, 0);
  assert.equal(g2.result.winner, 'killer');
});

test('回大廳會清掉這局的狀態但保留劇本選擇', () => {
  const g = toVote();
  E.resetToLobby(g);
  assert.equal(g.phase, 'lobby');
  assert.deepEqual(g.roleOf, {});
  assert.equal(g.scriptId, 'office-murder');
  assert.throws(() => E.selectScript(g, 'nope'), { code: 'NO_SCRIPT' });
});
