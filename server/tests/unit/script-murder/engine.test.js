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
  bad.roles.find(r => r.faction === 'innocent').faction = 'killer';
  assert.throws(() => S.validate(bad), /恰好一名兇手/);
  const bad2 = JSON.parse(JSON.stringify(S.getScript('office-murder')));
  bad2.clues[3].location = 'nowhere';
  assert.throws(() => S.validate(bad2), /不存在的地點/);
  const bad3 = JSON.parse(JSON.stringify(S.getScript('office-murder')));
  bad3.clues[0].kind = 'video';
  assert.throws(() => S.validate(bad3), /kind 不合法/);
  const bad4 = JSON.parse(JSON.stringify(S.getScript('office-murder')));
  bad4.truth.timeline[1].loc = 'roof';
  assert.throws(() => S.validate(bad4), new RegExp(`時間線 ${bad4.truth.timeline[1].t} 參照不存在的地點`));
});

test('立繪：portrait 選填、要是圖檔名，公開資料會帶出去（沒有就是 null）', () => {
  const s = S.getScript('office-murder');
  assert.ok(S.publicScript(s).roles.every(r => 'portrait' in r));
  const ok = JSON.parse(JSON.stringify(s));
  ok.roles[0].portrait = 'portrait-A.webp';
  assert.equal(S.publicScript(S.validate(ok)).roles[0].portrait, 'portrait-A.webp');
  const bad = JSON.parse(JSON.stringify(s));
  bad.roles[0].portrait = '../secret.json';
  assert.throws(() => S.validate(bad), /portrait 要是圖檔名/);
});

test('線索卡帶文件種類與結構化欄位，給前端套版型', () => {
  const s = S.getScript('office-murder');
  assert.ok(s.clues.every(c => c.kind), '每張線索都標了 kind');
  const phone = s.clues.find(c => c.id === 'L5D');
  assert.equal(phone.kind, 'phone');
  assert.equal(phone.rows.length, 3);
  assert.ok(s.clues.find(c => c.id === 'L14').hand);
});

test('人物稱呼：辦公室謀殺案一律用全名；簡稱與「姓＋稱謂」沒登記在 aliases 會被抓出來，同一個稱呼不能指向兩個人', () => {
  const script = S.getScript('office-murder');
  assert.ok(script.roles.every(r => !r.aliases?.length), '辦公室謀殺案統一用全名，不設別名');
  assert.deepEqual(S.undeclaredNameForms(script), []);
  const missing = JSON.parse(JSON.stringify(script));
  missing.clues[0].text += '雅雯看到張經理。';
  assert.deepEqual(S.undeclaredNameForms(missing), [{ form: '雅雯', person: '林雅雯' }, { form: '張經理', person: null }]);
  missing.roles.find(r => r.id === 'B').aliases = ['雅雯'];
  missing.roles.find(r => r.id === 'C').aliases = ['張經理'];
  assert.deepEqual(S.undeclaredNameForms(missing), []);
  const clash = JSON.parse(JSON.stringify(script));
  clash.roles.find(r => r.id === 'A').aliases = ['浩然'];
  clash.roles.find(r => r.id === 'C').aliases = ['浩然'];
  assert.throws(() => S.validate(clash), /稱呼「浩然」同時指向兩個人物/);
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

test('流程：序幕只有自我介紹，第一幕 brief → search → discuss → poll，最後一幕之後是最終投票', () => {
  const g = started();
  E.advance(g, 0);
  assert.deepEqual([g.phase, g.actIndex, g.step], ['act', 0, 'brief']);
  E.advance(g, 0);
  assert.deepEqual([g.actIndex, g.step], [1, 'brief'], '序幕寫了 discuss: false，介紹完直接進第一幕');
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

test('深入調查：要先持有母卡；子卡的幕次沒到不能查', () => {
  const g = goto(started(), 1, 'search');
  const a = pidOf(g, 'A');
  const b = pidOf(g, 'B');
  E.searchClue(g, a, 'L5');
  assert.throws(() => E.deepClue(g, b, 'L5'), { code: 'NO_CLUE' });
  assert.throws(() => E.deepClue(g, a, 'L5'), { code: 'TOO_EARLY' });  // L5D 是第二幕
  g.points[a] = 9; // 這裡只測深入規則，不測點數
  E.searchClue(g, a, 'L2');
  assert.throws(() => E.deepClue(g, b, 'L2'), { code: 'NO_CLUE' }); // 別人手上的卡看不到，不能深入
  E.deepClue(g, a, 'L2');
  assert.equal(g.clues.L3.owner, a);
  assert.throws(() => E.deepClue(g, a, 'L2'), { code: 'TAKEN' });
  goto(g, 2, 'search');
  E.deepClue(g, a, 'L5');
  assert.equal(g.clues.L5D.owner, a);
});

test('私發線索：第三幕開始時偵探拿到 D2；公開卡在劇情與必說裡依序公布', () => {
  const g = goto(started(), 1, 'brief');
  assert.equal(g.clues.P1, undefined); // 旁白還沒念完，道具還沒公布
  assert.equal(g.clues.D2, undefined);
  E.nextBriefItem(g, 0);
  assert.equal(g.clues.P1.public, true);
  assert.equal(g.clues.P2, undefined);
  E.advance(g, 0); // 房主跳過整段：剩下的道具也要補公開
  assert.equal(g.step, 'search');
  assert.ok(g.clues.P2.public && g.clues.P3.public);
  goto(g, 2, 'brief');
  assert.equal(g.clues.D2, undefined);
  goto(g, 3, 'brief');
  assert.equal(g.clues.D2.owner, pidOf(g, 'DET'));
  assert.equal(g.clues.D2.public, false);
});

test('翻到的線索不能公開：沒有 revealClue，只能在討論時用說的', () => {
  assert.equal(E.revealClue, undefined);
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
  E.castVote(g, pidOf(g, 'DET'), 'B');   // 2 票（B 是兇手）
  E.castVote(g, pidOf(g, 'C'), 'B');
  E.castVote(g, pidOf(g, 'B'), 'D');
  E.castVote(g, pidOf(g, 'A'), 'C');
  E.castVote(g, pidOf(g, 'D'), 'C');
  E.advance(g, 0);
  assert.equal(g.phase, 'reveal');
  assert.equal(g.result.tally.B, 3);
  assert.equal(g.result.winner, 'good');
  assert.deepEqual(new Set(E.winnerIds(g)), new Set(['A', 'C', 'D', 'DET'].map(r => pidOf(g, r))));
});

test('最終投票：平票算兇手勝；沒人投票也是兇手勝', () => {
  const g = toVote();
  E.castVote(g, pidOf(g, 'DET'), 'B');   // B 2 票
  E.castVote(g, pidOf(g, 'A'), 'C');
  E.castVote(g, pidOf(g, 'D'), 'C');     // C 2 票
  E.advance(g, 0);
  assert.equal(g.result.tie, true);
  assert.equal(g.result.winner, 'killer');
  assert.deepEqual(E.winnerIds(g), [pidOf(g, 'B')]);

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

test('劇情與必說：旁白 → 逐一公布道具 → 輪流發言，偵探先開場、其他人依角色順序', () => {
  const g = goto(started(), 1, 'brief');
  const kinds = g.brief.map(it => (it.kind === 'speak' ? it.roleId : it.kind === 'clue' ? it.clueId : it.kind));
  assert.deepEqual(kinds, ['narration', 'P1', 'P2', 'P3', 'DET', 'A', 'B', 'C', 'D']);
  assert.equal(g.endsAt, null, '劇情與必說不倒數');
  for (let i = 0; i < 4; i++) E.nextBriefItem(g, 0); // 劇情、三個道具都由房主往下
  assert.equal(E.briefItem(g).roleId, 'DET', '偵探先說出這一幕的題目，要排在大家前面');
  E.setReady(g, pidOf(g, 'DET'), true, 0);
  assert.equal(E.briefItem(g).roleId, 'A');
  assert.equal(g.endsAt, null);

  // 不是發言者按準備：擋下；發言者按「我說完了」：換下一位
  assert.throws(() => E.setReady(g, pidOf(g, 'B'), true, 0), { code: 'NOT_YOUR_TURN' });
  E.setReady(g, pidOf(g, 'A'), true, 0);
  assert.equal(E.briefItem(g).roleId, 'B');

  // 房主換下一位
  E.nextBriefItem(g, 0);
  assert.equal(E.briefItem(g).roleId, 'C');

  E.nextBriefItem(g, 0);
  E.nextBriefItem(g, 0); // 最後一位說完 → 搜證
  assert.equal(g.step, 'search');
  assert.equal(E.briefItem(g), null);
});

test('劇情與必說：電腦發言也不倒數，由房主換下一位；序幕也輪流自我介紹', () => {
  const g = E.createGame();
  E.startGame(g, ['p1'], 0, () => 0.999, ['bot-1', 'bot-2', 'bot-3', 'bot-4']);
  E.advance(g, 0);
  assert.deepEqual([g.actIndex, g.step], [0, 'brief']);
  assert.equal(g.brief.filter(it => it.kind === 'speak').length, 5);
  assert.deepEqual(g.brief.map(it => it.clueId ?? it.roleId), ['P0', 'DET', 'A', 'B', 'C', 'D'],
    '序幕旁白在讀手冊前就看過；先公布道具，偵探先介紹自己，其他人再照角色順序');
  E.nextBriefItem(g, 0);
  for (let i = 0; i < 5; i++) {
    assert.equal(E.briefItem(g).kind, 'speak');
    assert.equal(g.endsAt, null);
    E.nextBriefItem(g, 0);
  }
  assert.deepEqual([g.actIndex, g.step], [1, 'brief']);
});

test('主持人：不佔座位、不分配角色；遊戲開始後不能改，換局保留', () => {
  const g = E.createGame();
  E.setGm(g, 'gm');
  const seated = E.seatedIds(g, ['gm', ...PIDS]);
  assert.deepEqual(seated, PIDS);
  E.startGame(g, seated, 0);
  assert.equal(E.isPlayer(g, 'gm'), false);
  assert.equal(Object.keys(g.roleOf).length, 5);
  assert.throws(() => E.setGm(g, null), /遊戲開始後不能改主持人/);

  // 不會卡住推進：準備與投票都只看有角色的人
  PIDS.forEach(id => E.setReady(g, id, true));
  assert.equal(E.allReady(g, ['gm', ...PIDS]), true);
  assert.throws(() => E.setReady(g, 'gm', true), /只有玩家/);
  goto(g, 1, 'search');
  assert.throws(() => E.searchClue(g, 'gm', 'L1'), /只有玩家/);
  while (g.phase !== 'vote') E.advance(g, 0);
  assert.throws(() => E.castVote(g, 'gm', 'A'), /只有玩家/);

  E.resetToLobby(g);
  assert.equal(g.gmId, 'gm');
});
