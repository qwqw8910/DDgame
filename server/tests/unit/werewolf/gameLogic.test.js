'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../werewolf/gameLogic');

const ids = n => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const humans = n => ids(n).map(id => ({ id, nickname: id.toUpperCase() }));

// 開一局並指定角色（p1.. 依序）：roles 例如 ['wolf','wolf','seer','witch','villager','villager']
function mk(roles, settings = {}) {
  const game = L.createLobby(settings);
  L.startGame(game, humans(roles.length));
  // 座位順序固定為 p1..pN（startGame 預設會洗牌）
  game.seats.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  game.seats.forEach((s, i) => { s.seatNo = i + 1; });
  roles.forEach((r, i) => { L.seatOf(game, `p${i + 1}`).role = r; });
  return game;
}
const R6 = ['wolf', 'wolf', 'seer', 'witch', 'villager', 'villager'];
const R9 = ['wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'villager', 'villager', 'villager'];
const R12 = ['wolf', 'wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'guard', 'villager', 'villager', 'villager', 'villager'];

const zero = () => 0; // rng：永遠取第一個
const toNight1 = game => { L.advance(game, zero); }; // dealing → night

// 走完一整晚：acts 為各步驟的動作函式 { wolves, guard, witch, seer }，沒給的步驟直接推進
function runNight(game, acts = {}) {
  assert.equal(game.phase, 'night');
  while (game.phase === 'night') {
    const cur = L.currentStep(game);
    const fn = acts[cur.step];
    if (fn) fn(game);
    L.advance(game, zero);
  }
}
const wolfKill = target => g => {
  for (const w of g.seats.filter(s => s.role === 'wolf' && s.alive)) L.nightAct(g, w.id, { target });
};
// 夜晚結算完 → 處理 dawn 與遺言 / 獵人，直到進入 speak 或 finished
function toDay(game) {
  let guard = 20;
  while (!['speak', 'finished'].includes(game.phase) && guard--) {
    if (game.phase === 'hunter') L.hunterShoot(game, game.actorId, null, zero);
    else L.advance(game, zero);
  }
}
const aliveCount = g => L.aliveSeats(g).length;
function voteAll(g, target) {
  for (const id of L.voterIds(g)) L.castVote(g, id, id === target ? 'abstain' : target, zero);
}

test('預設板子：6～12 人角色張數正確', () => {
  for (const n of [6, 7, 8, 9, 10, 11, 12]) {
    assert.equal(Object.values(L.BOARDS[n]).reduce((a, c) => a + c, 0), n);
    const game = L.createLobby();
    L.startGame(game, humans(n));
    assert.equal(game.seats.length, n);
    assert.equal(game.seats.filter(s => s.role === 'wolf').length, L.BOARDS[n].wolf);
    assert.equal(game.phase, 'dealing');
  }
});

test('人數不是 6 / 9 / 12 → 拒絕開始', () => {
  const game = L.createLobby();
  assert.throws(() => L.startGame(game, humans(13)), { code: 'BAD_COUNT' });
  assert.equal(game.phase, 'lobby');
});

test('勝負模式 auto：6 人屠城、9 人屠邊', () => {
  assert.equal(mk(R6).winMode, 'city');
  assert.equal(mk(R9).winMode, 'edge');
  assert.equal(mk(R9, { winMode: 'city' }).winMode, 'city');
});

test('夜晚步驟只含板子裡有的角色（6 人無守衛）', () => {
  const g6 = mk(R6); toNight1(g6);
  assert.deepEqual(g6.night.steps.map(s => s.step), ['wolves', 'witch', 'seer']);
  const g12 = mk(R12); toNight1(g12);
  assert.deepEqual(g12.night.steps.map(s => s.step), ['guard', 'wolves', 'witch', 'seer']);
});

test('狼人擊殺：無人保護 → 目標死亡', () => {
  const g = mk(R6); toNight1(g);
  runNight(g, { wolves: wolfKill('p5') });
  assert.equal(L.seatOf(g, 'p5').alive, false);
  assert.deepEqual(g.dawn.deaths, [{ id: 'p5', cause: 'wolves' }]);
});

test('狼人意見不一致：多數決；平票隨機取其一；空刀 = 平安夜', () => {
  const g = mk(R9); toNight1(g);
  runNight(g, { wolves: (x) => { L.nightAct(x, 'p1', { target: 'p7' }); L.nightAct(x, 'p2', { target: 'p7' }); L.nightAct(x, 'p3', { target: 'p8' }); } });
  assert.equal(g.dawn.deaths[0].id, 'p7');

  const g2 = mk(R9); toNight1(g2);
  runNight(g2, { wolves: (x) => { L.nightAct(x, 'p1', { target: 'p7' }); L.nightAct(x, 'p2', { target: 'p8' }); } });
  assert.equal(g2.dawn.deaths.length, 1);
  assert.ok(['p7', 'p8'].includes(g2.dawn.deaths[0].id));

  const g3 = mk(R9); toNight1(g3);
  runNight(g3);
  assert.deepEqual(g3.dawn.deaths, []);
});

test('守衛守住 / 女巫解藥救人 → 不死；同守同救（奶穿）→ 死亡', () => {
  const guarded = mk(R12); toNight1(guarded);
  runNight(guarded, { guard: g => L.nightAct(g, 'p8', { target: 'p9' }), wolves: wolfKill('p9') });
  assert.deepEqual(guarded.dawn.deaths, []);

  const saved = mk(R12); toNight1(saved);
  runNight(saved, { wolves: wolfKill('p9'), witch: g => L.nightAct(g, 'p6', { save: true }) });
  assert.deepEqual(saved.dawn.deaths, []);
  assert.equal(saved.witch.antidote, false);

  const both = mk(R12); toNight1(both);
  runNight(both, {
    guard: g => L.nightAct(g, 'p8', { target: 'p9' }), wolves: wolfKill('p9'),
    witch: g => L.nightAct(g, 'p6', { save: true }),
  });
  assert.deepEqual(both.dawn.deaths, [{ id: 'p9', cause: 'wolves' }]);
});

test('守衛不能連續兩晚守同一人', () => {
  const g = mk(R12); toNight1(g);
  runNight(g, { guard: x => L.nightAct(x, 'p8', { target: 'p9' }) });
  L.beginNight(g, zero); // 直接進第二夜
  assert.throws(() => L.nightAct(g, 'p8', { target: 'p9' }), { code: 'GUARD_REPEAT' });
  L.nightAct(g, 'p8', { target: 'p10' });
});

test('女巫：毒藥致死且不能開槍；同晚只能一瓶；沒人被襲擊時不能救', () => {
  const g = mk(R12); toNight1(g);
  runNight(g, { witch: x => L.nightAct(x, 'p6', { poison: 'p7' }) });
  assert.deepEqual(g.dawn.deaths, [{ id: 'p7', cause: 'poison' }]);
  assert.equal(g.witch.poison, false);
  assert.equal(g.queue.some(q => q.type === 'hunter'), false); // 獵人被毒 → 不能開槍

  const g2 = mk(R12); toNight1(g2);
  L.advance(g2, zero); // 守衛 → 狼人
  L.advance(g2, zero); // 狼人 → 女巫
  assert.throws(() => L.nightAct(g2, 'p6', { save: true, poison: 'p9' }), { code: 'ONE_POTION' });
  assert.throws(() => L.nightAct(g2, 'p6', { save: true }), { code: 'BAD_TARGET' });
});

test('女巫自救只限第一晚', () => {
  const g = mk(R6); toNight1(g);
  runNight(g, { wolves: wolfKill('p4'), witch: x => L.nightAct(x, 'p4', { save: true }) });
  assert.deepEqual(g.dawn.deaths, []);

  const g2 = mk(R6); toNight1(g2);
  L.beginNight(g2, zero); // 第 2 夜
  assert.equal(g2.round, 2);
  g2.night.idx = 1; g2.night.wolfTarget = 'p4'; // 走到女巫步驟，被刀的是女巫
  assert.throws(() => L.nightAct(g2, 'p4', { save: true }), { code: 'NO_SELF_SAVE' });
});

test('夜晚行動：非該步驟 / 非持有者 / 重複行動 都被擋下', () => {
  const g = mk(R9); toNight1(g);
  assert.throws(() => L.nightAct(g, 'p4', { target: 'p1' }), { code: 'FORBIDDEN' }); // 預言家在狼人步驟
  assert.throws(() => L.nightAct(g, 'p7', { target: 'p1' }), { code: 'FORBIDDEN' }); // 平民永遠沒有步驟
  L.advance(g, zero); // → 女巫
  L.advance(g, zero); // → 預言家
  assert.throws(() => L.nightAct(g, 'p7', { target: 'p1' }), { code: 'FORBIDDEN' });
  L.nightAct(g, 'p4', { target: 'p1' });
  assert.throws(() => L.nightAct(g, 'p4', { target: 'p2' }), { code: 'ALREADY_ACTED' });
  assert.deepEqual(g.seerLog.p4, [{ round: 1, targetId: 'p1', isWolf: true }]);
});

test('獵人被狼人殺死可開槍', () => {
  const g = mk(R9); toNight1(g);
  runNight(g, { wolves: wolfKill('p6') });
  assert.equal(g.phase, 'dawn');
  L.advance(g, zero); // dawn → 遺言（第一夜）
  assert.equal(g.phase, 'lastwords');
  L.endLastWords(g, 'p6', zero);
  assert.equal(g.phase, 'hunter');
  L.hunterShoot(g, 'p6', 'p1', zero);
  assert.equal(L.seatOf(g, 'p1').alive, false);
  assert.equal(L.seatOf(g, 'p1').cause, 'shot');
  assert.equal(g.phase, 'speak');
});

test('投票：最高票放逐，遺言後入夜；公開票型', () => {
  const g = mk(R6); toNight1(g);
  runNight(g); toDay(g);
  assert.equal(g.phase, 'speak');
  while (g.phase === 'speak') L.advance(g, zero);
  assert.equal(g.phase, 'vote');
  voteAll(g, 'p1');
  assert.equal(g.phase, 'exile');
  assert.equal(g.lastVote.exiledId, 'p1');
  assert.equal(g.lastVote.votes.p2, 'p1');
  L.advance(g, zero);
  assert.equal(g.phase, 'lastwords');
  L.endLastWords(g, 'p1', zero);
  assert.equal(g.phase, 'night');
  assert.equal(g.round, 2);
});

test('平票 → PK → 第二輪；仍平票則無人出局', () => {
  const g = mk(R6); toNight1(g);
  runNight(g); toDay(g);
  while (g.phase === 'speak') L.advance(g, zero);
  L.voterIds(g).forEach((id, i) => L.castVote(g, id, i < 3 ? 'p3' : 'p4', zero)); // 6 人：3 對 3
  assert.equal(g.phase, 'pk');
  assert.deepEqual(g.speak.order, ['p3', 'p4']);
  while (g.phase === 'pk') L.advance(g, zero);
  assert.equal(g.phase, 'vote');
  assert.equal(g.vote.round, 2);
  assert.deepEqual(L.voterIds(g).sort(), ['p1', 'p2', 'p5', 'p6']); // 候選人不能投票
  assert.throws(() => L.castVote(g, 'p1', 'p5', zero), { code: 'BAD_TARGET' });
  L.castVote(g, 'p1', 'p3', zero); L.castVote(g, 'p2', 'p3', zero);
  L.castVote(g, 'p5', 'p4', zero); L.castVote(g, 'p6', 'p4', zero);
  assert.equal(g.phase, 'exile');
  assert.equal(g.lastVote.exiledId, null);
  assert.equal(g.lastVote.tie, true);
  assert.equal(aliveCount(g), 6);
});

test('全員棄票 → 無人出局', () => {
  const g = mk(R6); toNight1(g);
  runNight(g); toDay(g);
  while (g.phase === 'speak') L.advance(g, zero);
  for (const id of L.voterIds(g)) L.castVote(g, id, 'abstain', zero);
  assert.equal(g.phase, 'exile');
  assert.equal(g.lastVote.exiledId, null);
});

test('放逐最後一隻狼 → 遺言後結算為好人勝', () => {
  const g = mk(R6); toNight1(g);
  runNight(g); toDay(g);
  L.seatOf(g, 'p2').alive = false; // 另一隻狼已出局
  while (g.phase === 'speak') L.advance(g, zero);
  voteAll(g, 'p1');
  L.advance(g, zero);
  L.endLastWords(g, 'p1', zero);
  assert.equal(g.phase, 'finished');
  assert.equal(g.result.winner, 'good');
  assert.deepEqual(g.winnerIds.sort(), ['p3', 'p4', 'p5', 'p6']);
});

test('勝負：屠邊（神職全滅 / 平民全滅）與屠城', () => {
  const edge = mk(R9, { winMode: 'edge' });
  ['p4', 'p5', 'p6'].forEach(id => { L.seatOf(edge, id).alive = false; });
  assert.deepEqual(L.checkWin(edge), { winner: 'wolf', reason: 'gods-out' });

  const edge2 = mk(R9, { winMode: 'edge' });
  ['p7', 'p8', 'p9'].forEach(id => { L.seatOf(edge2, id).alive = false; });
  assert.deepEqual(L.checkWin(edge2), { winner: 'wolf', reason: 'villagers-out' });

  const city = mk(R9, { winMode: 'city' });
  ['p4', 'p5', 'p6'].forEach(id => { L.seatOf(city, id).alive = false; });
  assert.equal(L.checkWin(city), null); // 屠城：還有平民
  ['p7', 'p8', 'p9'].forEach(id => { L.seatOf(city, id).alive = false; });
  assert.deepEqual(L.checkWin(city), { winner: 'wolf', reason: 'all-good-out' });
});

test('夜晚殺光最後神職（屠邊）→ 結算為狼人勝，winnerIds 為狼人真人', () => {
  const g = mk(R6, { winMode: 'edge' }); toNight1(g);
  L.seatOf(g, 'p3').alive = false; // 預言家已死
  runNight(g, { wolves: wolfKill('p4') }); // 女巫被殺 → 神職全滅
  toDay(g);
  assert.equal(g.phase, 'finished');
  assert.equal(g.result.winner, 'wolf');
  assert.deepEqual(g.winnerIds.sort(), ['p1', 'p2']);
});

test('主動離開：座位出局、整局繼續；好人全部離開則狼人勝', () => {
  const g = mk(R6); toNight1(g);
  L.playerLeft(g, 'p5', zero);
  assert.equal(L.seatOf(g, 'p5').left, true);
  assert.equal(L.seatOf(g, 'p5').alive, false);
  assert.equal(g.phase, 'night');
  ['p3', 'p4', 'p6'].forEach(id => L.playerLeft(g, id, zero));
  assert.equal(g.phase, 'finished');
  assert.equal(g.result.winner, 'wolf');
});

test('視圖隱私：他人角色為 null、狼人看得到同伴、預言家紀錄只給預言家', () => {
  const g = mk(R9); toNight1(g);
  const v1 = L.buildView(g, 'p1'); // 狼人
  assert.equal(v1.me.role, 'wolf');
  assert.deepEqual(v1.me.wolfMates.sort(), ['p2', 'p3']);
  assert.ok(v1.seats.every(s => s.role === null));
  const v7 = L.buildView(g, 'p7'); // 平民
  assert.deepEqual(v7.me.wolfMates, []);
  assert.equal(v7.me.prompt, null);
  assert.equal(v7.me.wolfChat, null);
  const spec = L.buildView(g, null);
  assert.equal(spec.me, null);
  assert.ok(spec.seats.every(s => s.role === null));
  assert.equal(JSON.stringify(spec.seats).includes('wolf'), false);

  // 夜晚提示：只有輪到的角色（且存活）才有
  assert.deepEqual(L.buildView(g, 'p1').me.prompt, { step: 'wolves', done: false });
  assert.equal(L.buildView(g, 'p4').me.prompt, null);
  L.advance(g, zero); L.advance(g, zero); // → 預言家
  L.nightAct(g, 'p4', { target: 'p1' });
  assert.equal(L.buildView(g, 'p4').me.seerLog.length, 1);
  assert.equal(L.buildView(g, 'p5').me.seerLog, null);
  assert.equal(JSON.stringify(L.buildView(g, 'p1')).includes('isWolf'), false);
});

test('夜晚步驟的公開資訊：所有人拿到一樣的回合資訊，不含誰是什麼角色', () => {
  const g = mk(R9); toNight1(g);
  const expected = { stepNo: 1, stepTotal: 3, startsAt: g.night.startsAt, step: 'wolves', steps: ['wolves', 'witch', 'seer'] };
  for (const s of g.seats) assert.deepEqual(L.buildView(g, s.id).night, expected);
  assert.deepEqual(L.buildView(g, null).night, expected);
});

test('死者視圖預設看不到身份、deadSeeAll 可看；結算後公開全部身份與回放', () => {
  const g = mk(R6, { deadSeeAll: false }); toNight1(g);
  L.seatOf(g, 'p5').alive = false;
  assert.ok(L.buildView(g, 'p5').seats.every(s => s.role === null));
  g.settings.deadSeeAll = true;
  assert.equal(L.buildView(g, 'p5').seats.find(s => s.id === 'p1').role, 'wolf');
  assert.equal(L.buildView(g, 'p6').seats.find(s => s.id === 'p1').role, null); // 活人仍看不到

  g.settings.deadSeeAll = false;
  g.phase = 'finished'; g.result = { winner: 'good', reason: 'wolves-out' }; g.winnerIds = [];
  const v = L.buildView(g, 'p6');
  assert.equal(v.result.roles.p1, 'wolf');
  assert.ok(v.seats.every(s => s.role));
});

test('狼人頻道預設關閉：不能發言、視圖也沒有頻道', () => {
  const g = mk(R6); toNight1(g);
  assert.equal(g.settings.wolfChat, false);
  assert.throws(() => L.wolfChat(g, 'p1', 'hi'), { code: 'FORBIDDEN' });
  assert.equal(L.buildView(g, 'p1').me.wolfChat, null);
});

test('狼人頻道：只有夜晚的狼人能發言，視圖只給狼人', () => {
  const g = mk(R6, { wolfChat: true }); toNight1(g);
  assert.ok(L.wolfChat(g, 'p1', ' 今晚刀 5 號 '));
  assert.throws(() => L.wolfChat(g, 'p5', 'hi'), { code: 'FORBIDDEN' });
  assert.equal(L.buildView(g, 'p2').me.wolfChat[0].text, '今晚刀 5 號');
  assert.equal(L.buildView(g, 'p5').me.wolfChat, null);
  assert.equal(JSON.stringify(L.buildView(g, null)).includes('今晚刀'), false);
});

test('重置回大廳：保留設定與機器人', () => {
  const g = mk(R6, { winMode: 'edge', speakSeconds: 60 });
  g.bots = [{ id: 'bot-1', nickname: 'b' }];
  L.resetToLobby(g);
  assert.equal(g.phase, 'lobby');
  assert.equal(g.settings.winMode, 'edge');
  assert.equal(g.settings.speakSeconds, 60);
  assert.equal(g.bots.length, 1);
  assert.equal(g.seats.length, 0);
});

test('機器人補滿人數後可開局，winnerIds 不含機器人', () => {
  const g = L.createLobby();
  L.addBots(g, 6, 1);
  assert.equal(g.bots.length, 5);
  L.startGame(g, humans(1));
  assert.equal(g.seats.length, 6);
  assert.equal(g.seats.filter(s => s.bot).length, 5);
  g.seats.filter(s => s.role !== 'wolf').forEach(s => { s.alive = false; }); // 好人全滅 → 狼人勝
  L.playerLeft(g, 'p1', zero);
  assert.equal(g.phase, 'finished');
  assert.deepEqual(g.winnerIds, []); // 贏的都是機器人 / 已離開者，不計分
});

test('夜晚回合與時長不受角色死活影響（女巫、預言家死了也照常走完整時間，不能從節奏猜出誰死）', () => {
  // 回傳每一步 [步驟名, 時長 ms]（rng 取 0 → 抖動為 0，時長完全由設定決定）
  const timeline = g => {
    const out = [];
    let now = g.endsAt;
    while (g.phase === 'night') {
      const cur = L.currentStep(g).step;
      L.advance(g, zero, now);
      out.push([cur, g.phase === 'night' ? g.endsAt - now : null]);
      now = g.endsAt ?? now;
    }
    return out;
  };
  const alive = mk(R9); toNight1(alive);
  const dead = mk(R9); toNight1(dead);
  for (const role of ['seer', 'witch']) L.seatOf(dead, dead.seats.find(s => s.role === role).id).alive = false;
  assert.deepEqual(L.buildView(dead, 'p1').night.steps, L.buildView(alive, 'p1').night.steps);
  assert.deepEqual(timeline(dead), timeline(alive));
});

test('死因隱藏：夜晚死亡在結算前只公布「昨夜出局」，dawn 不含死因', () => {
  const g = mk(R6); toNight1(g);
  runNight(g, { wolves: wolfKill('p5'), witch: x => L.nightAct(x, 'p4', { poison: 'p6' }) });
  const v = L.buildView(g, 'p3');
  assert.deepEqual(v.dawn.deaths, [{ id: 'p5' }, { id: 'p6' }]);
  assert.equal(v.seats.find(s => s.id === 'p5').cause, 'night');
  assert.equal(v.seats.find(s => s.id === 'p6').cause, 'night');
  g.phase = 'finished'; g.result = { winner: 'wolf', reason: 'all-good-out' }; g.winnerIds = [];
  assert.equal(L.buildView(g, 'p3').seats.find(s => s.id === 'p6').cause, 'poison');
});

test('互動入口不傳 rng / now 時，下一階段的 endsAt 必須是有效時間（回歸：曾為 NaN 導致卡在發言）', () => {
  const g = mk(R9); toNight1(g);
  runNight(g, { wolves: wolfKill('p6') });
  L.advance(g); // dawn → 遺言
  L.endLastWords(g, 'p6');
  assert.ok(Number.isFinite(g.endsAt), 'hunter endsAt');
  L.hunterShoot(g, 'p6', null);
  assert.equal(g.phase, 'speak');
  assert.ok(Number.isFinite(g.endsAt), 'speak endsAt');
  L.endSpeech(g, g.speak.order[0]);
  assert.ok(Number.isFinite(g.endsAt), 'next speaker endsAt');
  while (g.phase === 'speak') L.advance(g);
  for (const id of L.voterIds(g)) L.castVote(g, id, 'abstain');
  assert.equal(g.phase, 'exile');
  assert.ok(Number.isFinite(g.endsAt), 'exile endsAt');
});

// ── 搗亂者 ──────────────────────────────────────────────────────
const R9P = ['wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'prankster', 'villager', 'villager'];

test('搗亂者：9 / 12 人板子各有 1 位、6 人沒有', () => {
  assert.equal(L.BOARDS[9].prankster, 1);
  assert.equal(L.BOARDS[12].prankster, 1);
  assert.equal(L.BOARDS[6].prankster, undefined);
  for (const n of [9, 12]) {
    const b = L.BOARDS[n];
    const total = Object.values(b).reduce((a, c) => a + c, 0);
    assert.equal(total, n);
  }
});

test('搗亂者：沒指定就不能確認；指定後視為已確認，全員確認即入夜', () => {
  const g = mk(R9P);
  for (const s of g.seats) if (s.id !== 'p7') s.confirmed = true;
  assert.throws(() => L.confirmRole(g, 'p7'), { code: 'NEED_PRANK' });
  assert.throws(() => L.setPrank(g, 'p7', { targetId: 'p7', text: 'x' }), { code: 'BAD_TARGET' });
  assert.throws(() => L.setPrank(g, 'p7', { targetId: 'p1', text: '   ' }), { code: 'BAD_TEXT' });
  assert.throws(() => L.setPrank(g, 'p1', { targetId: 'p2', text: 'x' }), { code: 'FORBIDDEN' });
  L.setPrank(g, 'p7', { targetId: 'p1', text: '我今天吃了拉麵'.repeat(10) }, zero);
  assert.equal(g.phase, 'night');
  assert.equal(g.prank.targetId, 'p1');
  assert.equal(g.prank.text.length, L.PRANK_TEXT_MAX);
  assert.equal(g.log[0].t, 'prank');
});

test('搗亂者：發牌逾時沒指定 → 系統隨機補一個', () => {
  const g = mk(R9P);
  L.advance(g, zero);
  assert.equal(g.phase, 'night');
  assert.equal(g.prank.prankId, 'p7');
  assert.notEqual(g.prank.targetId, 'p7');
  assert.ok(g.prank.text);
});

test('搗亂者：只有被指定者看到台詞，搗亂者死亡後消失', () => {
  const g = mk(R9P);
  L.setPrank(g, 'p7', { targetId: 'p2', text: '香蕉' }, zero);
  for (const s of g.seats) s.confirmed = true;
  L.advance(g, zero);
  assert.deepEqual(L.buildView(g, 'p2').me.mission, { text: '香蕉' });
  assert.equal(L.buildView(g, 'p1').me.mission, null);
  assert.deepEqual(L.buildView(g, 'p7').me.prank, { targetId: 'p2', text: '香蕉', happy: 0, unhappy: 0, verdictDone: false });
  assert.equal(L.buildView(g, 'p2').me.prank, null);
  assert.equal(L.buildView(g, 'p2').result, null);
  L.seatOf(g, 'p7').alive = false;
  assert.equal(L.buildView(g, 'p2').me.mission, null);
});

test('搗亂者：屠邊時算在平民邊（平民與搗亂者都出局才算平民全滅）', () => {
  const g = mk(R9P, { winMode: 'edge' });
  L.seatOf(g, 'p8').alive = false;
  L.seatOf(g, 'p9').alive = false;
  assert.equal(L.checkWin(g), null);
  L.seatOf(g, 'p7').alive = false;
  assert.deepEqual(L.checkWin(g), { winner: 'wolf', reason: 'villagers-out' });
});

// ── 局中節奏與互動優化（docs/werewolf-spec.md 5.5）──────────────────────

test('夜晚縮時：預設每步 15 秒；狼人步驟多給討論時間；入夜前有緩衝倒數', () => {
  const g = mk(R6);
  assert.equal(g.settings.nightStepSeconds, 15);
  const t0 = 1_000_000;
  L.advance(g, () => 0, t0); // dealing → night（rng 固定 0 → 無抖動）
  assert.equal(g.night.startsAt, t0 + L.config.nightPreludeSeconds * 1000);
  // R6 沒有守衛：第一步是狼人 → 緩衝 + (15 + 10) 秒
  assert.equal(L.currentStep(g).step, 'wolves');
  assert.equal(g.endsAt, g.night.startsAt + (15 + L.config.wolfStepExtraSeconds) * 1000);
  const t1 = t0 + 50_000;
  L.advance(g, () => 0, t1); // 狼人 → 女巫
  assert.equal(L.currentStep(g).step, 'witch');
  assert.equal(g.endsAt, t1 + 15 * 1000);
});

test('夜間預測：所有人（含死者、沒技能的人）可猜，只回給本人，不影響結算', () => {
  const g = mk(R6);
  toNight1(g);
  L.seatOf(g, 'p6').alive = false; // 死者也可以參加
  L.nightGuess(g, 'p5', 'p1'); // 平民
  L.nightGuess(g, 'p6', 'p2'); // 死者
  L.nightGuess(g, 'p3', 'p4'); // 預言家
  assert.equal(L.buildView(g, 'p5').me.guess, 'p1');
  assert.equal(L.buildView(g, 'p3').me.guess, 'p4');
  assert.equal(L.buildView(g, 'p1').me.guess, null); // 別人的預測看不到
  assert.equal(L.buildView(g, null).me, null);
  assert.throws(() => L.nightGuess(g, 'p5', 'p6'), { code: 'BAD_TARGET' }); // 不能猜已出局的人
  L.nightGuess(g, 'p5', null); // 取消
  assert.equal(L.buildView(g, 'p5').me.guess, null);
});

test('夜間預測：結算計分，結算畫面公布最神算子', () => {
  const g = mk(R6);
  toNight1(g);
  L.nightGuess(g, 'p5', 'p6'); // 猜中
  L.nightGuess(g, 'p3', 'p1'); // 沒中
  runNight(g, { wolves: wolfKill('p6') });
  assert.deepEqual(L.buildView(g, 'p5').me.guessLast, { round: 1, targetId: 'p6', hit: true });
  assert.equal(L.buildView(g, 'p3').me.guessLast.hit, false);
  assert.deepEqual(L.buildView(g, 'p5').me.guessStats, { hits: 1, total: 1 });
  assert.equal(L.buildView(g, 'p4').me.guessLast, null); // 沒猜過
  g.phase = 'finished';
  g.result = { winner: 'good', reason: 'wolves-out' };
  const res = L.buildView(g, 'p1').result.guess;
  assert.deepEqual(res.bestIds, ['p5']);
  assert.equal(res.stats.length, 2);
});

test('夜間預測：只能在夜晚進行', () => {
  const g = mk(R6);
  assert.throws(() => L.nightGuess(g, 'p5', 'p1'), { code: 'BAD_PHASE' }); // dealing
  toNight1(g);
  runNight(g, {});
  assert.throws(() => L.nightGuess(g, 'p5', 'p1'), { code: 'BAD_PHASE' }); // 天亮後
});

test('搗亂者表態：只有對方發言時能表態、每輪一次、全場公告但不洩漏搗亂者', () => {
  const g = mk(R9P);
  L.setPrank(g, 'p7', { targetId: 'p2', text: '香蕉' }, zero);
  assert.throws(() => L.prankVerdict(g, 'p7', 'happy'), { code: 'BAD_PHASE' }); // 發牌階段
  for (const s of g.seats) s.confirmed = true;
  L.advance(g, zero);
  runNight(g, {});
  toDay(g);
  assert.equal(g.phase, 'speak');
  // 輪到 p2 之前不能表態
  while (L.currentSpeakerId(g) !== 'p2') L.advance(g, zero);
  assert.throws(() => L.prankVerdict(g, 'p2', 'happy'), { code: 'FORBIDDEN' }); // 非搗亂者
  assert.throws(() => L.prankVerdict(g, 'p7', 'meh'), { code: 'BAD_ACTION' });
  assert.equal(L.buildView(g, 'p1').prankNotice, null);
  L.prankVerdict(g, 'p7', 'unhappy');
  // 全場（含觀戰者）都看得到公告；公告只有結論與對象，沒有搗亂者是誰
  for (const viewer of ['p1', 'p2', 'p7', null]) {
    const n = L.buildView(g, viewer).prankNotice;
    assert.equal(n.verdict, 'unhappy');
    assert.equal(n.targetId, 'p2');
    assert.equal(JSON.stringify(n).includes('p7'), false);
  }
  assert.throws(() => L.prankVerdict(g, 'p7', 'happy'), { code: 'ALREADY_ACTED' }); // 同一輪只能一次
  assert.equal(L.buildView(g, 'p7').me.prank.verdictDone, true);
  // 換下一位發言：公告消失，搗亂者在別人發言時不能表態
  L.advance(g, zero);
  assert.equal(L.buildView(g, 'p1').prankNotice, null);
  assert.throws(() => L.prankVerdict(g, 'p7', 'happy'), { code: 'BAD_TARGET' });
  assert.deepEqual(
    { happy: L.buildView(g, 'p7').me.prank.happy, unhappy: L.buildView(g, 'p7').me.prank.unhappy },
    { happy: 0, unhappy: 1 },
  );
  // 被指定者看不到搗亂者的任何統計
  assert.equal(L.buildView(g, 'p2').me.prank, null);
});

test('搗亂者表態：搗亂者出局後不能再表態；結算回放含全部表態', () => {
  const g = mk(R9P);
  L.setPrank(g, 'p7', { targetId: 'p2', text: '香蕉' }, zero);
  for (const s of g.seats) s.confirmed = true;
  L.advance(g, zero);
  runNight(g, {});
  toDay(g);
  while (L.currentSpeakerId(g) !== 'p2') L.advance(g, zero);
  L.prankVerdict(g, 'p7', 'happy');
  L.seatOf(g, 'p7').alive = false;
  g.prank.verdict = null; // 模擬新的一輪
  assert.throws(() => L.prankVerdict(g, 'p7', 'happy'), { code: 'FORBIDDEN' });
  g.phase = 'finished';
  g.result = { winner: 'good', reason: 'wolves-out' };
  assert.equal(L.buildView(g, 'p1').result.prank.verdicts.length, 1);
});

// ── 角色外觀（look）────────────────────────────────────────────
test('look：白名單驗證，只能在大廳', () => {
  const game = L.createLobby();
  L.setLook(game, 'p1', { animal: 'fox', color: 'amber' });
  assert.deepEqual(game.looks.p1, { animal: 'fox', color: 'amber' });
  for (const bad of [null, {}, { animal: 'dragon', color: 'amber' }, { animal: 'fox', color: 'neon' }, { animal: 'fox' }]) {
    assert.throws(() => L.setLook(game, 'p1', bad), { code: 'BAD_LOOK' });
  }
  assert.deepEqual(game.looks.p1, { animal: 'fox', color: 'amber' }, '失敗不改動');
  game.phase = 'dealing';
  assert.throws(() => L.setLook(game, 'p1', { animal: 'cat', color: 'ash' }), { code: 'BAD_PHASE' });
});

test('look：撞到同一組合時後到的人自動換顏色，先到的不變', () => {
  const game = L.createLobby();
  L.setLook(game, 'p1', { animal: 'fox', color: 'amber' });
  L.setLook(game, 'p2', { animal: 'fox', color: 'amber' });
  assert.deepEqual(game.looks.p1, { animal: 'fox', color: 'amber' });
  assert.equal(game.looks.p2.animal, 'fox');
  assert.notEqual(game.looks.p2.color, 'amber');
  // 自己重送同一組不算撞
  L.setLook(game, 'p1', { animal: 'fox', color: 'amber' });
  assert.deepEqual(game.looks.p1, { animal: 'fox', color: 'amber' });
  // 同動物 8 色用完 → 換動物
  for (let i = 3; i <= 9; i++) L.setLook(game, `p${i}`, { animal: 'fox', color: 'amber' });
  L.setLook(game, 'p10', { animal: 'fox', color: 'amber' });
  assert.notEqual(game.looks.p10.animal, 'fox');
  const keys = Object.values(game.looks).map(l => `${l.animal}|${l.color}`);
  assert.equal(new Set(keys).size, keys.length, '沒有重複組合');
});

test('look：開局帶入座位、沒選的人自動分配且不重複；回大廳後保留', () => {
  const game = L.createLobby();
  L.setLook(game, 'p1', { animal: 'panda', color: 'ash' });
  L.startGame(game, humans(6));
  const keys = game.seats.map(s => `${s.look.animal}|${s.look.color}`);
  assert.equal(new Set(keys).size, 6);
  assert.deepEqual(L.seatOf(game, 'p1').look, { animal: 'panda', color: 'ash' });
  const v = L.buildView(game, 'p2');
  assert.deepEqual(v.seats.find(s => s.id === 'p1').look, { animal: 'panda', color: 'ash' }, '所有人看得到');
  assert.deepEqual(L.buildView(game, null).looks.p1, { animal: 'panda', color: 'ash' });
  L.resetToLobby(game);
  assert.deepEqual(game.looks.p1, { animal: 'panda', color: 'ash' });
  assert.equal(Object.keys(game.looks).length, 6);
});

test('look：機器人自動分配，移除機器人時釋放', () => {
  const game = L.createLobby();
  L.setLook(game, 'p1', { animal: 'fox', color: 'amber' });
  L.addBots(game, 6, 1);
  assert.equal(Object.keys(game.looks).length, 6);
  for (const b of game.bots) assert.ok(game.looks[b.id]);
  const keys = Object.values(game.looks).map(l => `${l.animal}|${l.color}`);
  assert.equal(new Set(keys).size, 6);
  L.removeBots(game);
  assert.deepEqual(Object.keys(game.looks), ['p1']);
  L.removeLook(game, 'p1');
  assert.deepEqual(game.looks, {});
});
