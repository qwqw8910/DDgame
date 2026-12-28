'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../../script-murder/engine');
const { buildView } = require('../../../script-murder/view');

const PIDS = ['p1', 'p2', 'p3', 'p4', 'p5'];

function started() {
  const g = E.createGame();
  E.startGame(g, PIDS, 0, () => 0.999); // A, B, C, D, DET → p1..p5
  return g;
}
function goto(g, act, step) {
  if (g.phase === 'reading') E.advance(g, 0);
  while (!(g.actIndex === act && g.step === step)) E.advance(g, 0);
  return g;
}
const view = (g, viewerId, onlineIds = PIDS) => buildView(g, { viewerId, onlineIds, names: {}, hostId: 'p1' });

test('大廳：只有目錄與公開劇本資料', () => {
  const v = view(E.createGame(), 'p1');
  assert.equal(v.phase, 'lobby');
  assert.equal(v.me, null);
  assert.equal(v.catalog[0].id, 'office-murder');
  assert.equal(v.seats, undefined);
});

test('讀手冊時看得到序幕旁白（公開資料），看不到之後幕次的旁白', () => {
  const g = started();
  const v = view(g, 'p1');
  assert.equal(v.phase, 'reading');
  assert.deepEqual(v.narration, v.script.opening);
  assert.ok(v.narration.some(t => t.includes('你的手冊是你的記憶')));
  assert.ok(!JSON.stringify(v).includes('毒物報告送來了'));
});

test('手冊只給本人；陣營不外流（兇手自己也不知道）；必說只解鎖到目前幕', () => {
  const g = started();
  const vA = view(g, 'p1');
  assert.equal(vA.me.roleId, 'A');
  assert.equal(vA.me.faction, 'suspect', 'hiddenKiller：兇手本人也只看到嫌疑人');
  assert.deepEqual(Object.keys(vA.me.book.mustSay), ['1']);
  for (const pid of PIDS) {
    assert.ok(!JSON.stringify(view(g, pid)).includes('killer'), `${pid} 的視圖不能出現兇手陣營`);
  }
  assert.equal(view(g, 'p5').me.faction, 'detective');
  assert.ok(vA.me.book.secret.length && vA.me.book.dig.length, '本人看得到自己的秘密與要挖的');
  assert.ok(view(g, 'p5').me.book.ability.length, '偵探有能力段落');
  assert.ok(!JSON.stringify(view(g, 'p2')).includes(vA.me.book.secret[0]), '別人看不到');
  goto(g, 3, 'brief');
  assert.deepEqual(Object.keys(view(g, 'p1').me.book.mustSay), ['1', '2', '3']);
});

test('觀戰者沒有 me，也看不到任何私有線索內容', () => {
  const g = goto(started(), 1, 'search');
  E.searchClue(g, 'p1', 'L1');
  const v = view(g, null);
  assert.equal(v.me, null);
  const card = v.clues.find(c => c.id === 'L1');
  assert.equal(card.taken, true);
  assert.equal(card.text, undefined);
});

test('線索可見性：可翻的只有標題；被拿走只顯示持有者，內容一直只有持有者看得到', () => {
  const g = goto(started(), 1, 'search');
  const before = view(g, 'p2').clues.find(c => c.id === 'L1');
  assert.deepEqual(Object.keys(before).sort(), ['available', 'id', 'location', 'title']);
  E.searchClue(g, 'p1', 'L1');
  assert.ok(view(g, 'p1').clues.find(c => c.id === 'L1').text);
  const other = view(g, 'p2').clues.find(c => c.id === 'L1');
  assert.equal(other.owner, 'p1');
  assert.equal(other.text, undefined);
  goto(g, 2, 'search');
  assert.equal(view(g, 'p2').clues.find(c => c.id === 'L1').text, undefined);
});

test('偵探的台詞和提醒分開；提醒只有他自己看得到，也只解鎖到目前幕', () => {
  const g = goto(started(), 3, 'brief');
  const { mustSay, cues } = view(g, 'p5').me.book;
  assert.deepEqual(Object.keys(mustSay), ['0', '1', '2', '3']);
  assert.deepEqual(Object.keys(cues), ['0', '1', '2', '3']);
  assert.ok(cues[3].some(t => t.includes('私密資訊')));
  assert.ok(!JSON.stringify(mustSay).includes('私密資訊'), '台詞照著唸也不會說出他另外拿到線索');
  for (const id of ['p1', 'p2', 'p3', 'p4', null]) {
    const seen = JSON.stringify(view(g, id));
    for (const line of [...mustSay[3], ...cues[3]].filter(t => !t.startsWith('請大家'))) assert.ok(!seen.includes(line), `${id}：${line}`);
  }
});

test('偵探私密線索：別人連標題都看不到', () => {
  const g = goto(started(), 3, 'brief');
  assert.ok(view(g, 'p5').clues.find(c => c.id === 'D2')?.text);
  assert.equal(view(g, 'p1').clues.find(c => c.id === 'D2'), undefined);
});

test('深入調查狀態：later／available／taken', () => {
  const g = goto(started(), 1, 'search');
  g.points.p1 = 9;
  E.searchClue(g, 'p1', 'L5');
  E.searchClue(g, 'p1', 'L2');
  const mine = id => view(g, 'p1').clues.find(c => c.id === id);
  assert.equal(mine('L5').deep, 'later');
  assert.equal(mine('L2').deep, 'available');
  E.deepClue(g, 'p1', 'L2');
  assert.equal(mine('L2').deep, 'taken');
});

test('階段投票：進行中只給人數，結束後只公布票數分布', () => {
  const g = goto(started(), 1, 'poll');
  E.castPoll(g, 'p1', 'D');
  E.castPoll(g, 'p2', 'D');
  let v = view(g, 'p1');
  assert.deepEqual(v.poll, { voters: 2, total: 5 });
  assert.equal(v.pollHistory.length, 0);
  assert.equal(v.me.poll, 'D');
  E.advance(g, 0);
  v = view(g, 'p3');
  assert.deepEqual(v.pollHistory[0].counts, { D: 2 });
  assert.ok(!JSON.stringify(v.pollHistory).includes('p1'), '不能看出誰投誰');
});

test('斷線玩家的必說不會出現在別人的視圖：只能本人口頭說', () => {
  const g = goto(started(), 2, 'brief');
  const online = ['p1', 'p2', 'p3', 'p5'];
  while (E.briefItem(g)?.roleId !== 'D') E.nextBriefItem(g, 0);
  const v = view(g, 'p1', online);
  assert.equal(v.brief.items[v.brief.idx].roleId, 'D');
  assert.equal(v.offlineMustSay, undefined);
  assert.ok(!JSON.stringify(v).includes('門我自己沒試')); // 王建德必說裡獨有的一句
});

test('真相公開：角色陣營、票型、時間線，所有線索內容都看得到', () => {
  const g = started();
  E.advance(g, 0);
  while (g.phase !== 'vote') E.advance(g, 0);
  E.castVote(g, 'p5', 'B');
  E.advance(g, 0);
  const v = view(g, null);
  assert.equal(v.reveal.factions.B, 'killer');
  assert.equal(v.reveal.winner, 'good');
  assert.ok(v.reveal.truth.timeline.length > 5);
  assert.ok(v.narration[0].includes('林雅雯'));
  assert.equal(view(g, g.playerOf.B).me.faction, 'killer', '揭曉後兇手才看到自己的陣營');
});

test('還沒翻的卡只在搜證步驟列出', () => {
  const g = goto(started(), 1, 'brief');
  assert.equal(view(g, 'p1').clues.filter(c => c.available).length, 0);
  goto(g, 1, 'search');
  assert.ok(view(g, 'p1').clues.filter(c => c.available).length > 0);
});

test('還沒開放的地點：玩家與觀戰者拿不到名稱和圖，開放後才有；主持人與揭曉後看得到全部', () => {
  const locs = (g, id) => Object.fromEntries(view(g, id).script.locations.map(l => [l.id, l]));
  const g = E.createGame();
  E.setGm(g, 'gm');
  for (const id of ['p1', null]) assert.ok(!JSON.stringify(view(g, id).script.locations).includes('隨身包'), '大廳');
  E.startGame(g, PIDS, 0, () => 0.999);
  goto(g, 1, 'search');
  for (const id of [...PIDS, null]) {
    assert.deepEqual([locs(g, id).bag.name, locs(g, id).bag.image, locs(g, id).bag.fromAct], [null, null, 2]);
    assert.equal(locs(g, id).car.name, null);
    assert.equal(locs(g, id).desk.name, '死者的辦公桌');
  }
  assert.equal(locs(g, 'gm').bag.name, '林雅雯的隨身包');
  goto(g, 2, 'search');
  assert.equal(locs(g, 'p1').bag.name, '林雅雯的隨身包');
  assert.equal(locs(g, 'p1').car.name, null, '第四幕才開放');
  while (g.phase !== 'reveal') E.advance(g, 0);
  assert.ok(view(g, 'p1').script.locations.every(l => l.name));
});

test('搜證點上限：每幕依角色給自己的上限，用掉點數不影響上限', () => {
  const g = goto(started(), 1, 'search');
  assert.equal(view(g, 'p1').me.pointsMax, 2);
  assert.equal(view(g, 'p5').me.pointsMax, 3, '偵探多 1 點');
  E.searchClue(g, 'p1', 'L1');
  assert.deepEqual([view(g, 'p1').me.points, view(g, 'p1').me.pointsMax], [1, 2]);
  assert.equal(view(goto(started(), 0, 'brief'), 'p1').me.pointsMax, 0, '序幕沒有搜證');
});

test('插畫：只給目前這一幕的圖，真相插畫揭曉後才送', () => {
  const g = goto(started(), 1, 'brief');
  const early = JSON.stringify(view(g, 'p1'));
  assert.equal(view(g, 'p1').actImage, 'act-1.webp');
  assert.ok(!early.includes('act-2.webp') && !early.includes('finale-'));
  while (g.phase !== 'vote') { assert.ok(!JSON.stringify(view(g, 'p1')).includes('finale-')); E.advance(g, 0); }
  assert.ok(!JSON.stringify(view(g, 'p1')).includes('finale-'));
  E.advance(g, 0);
  assert.equal(view(g, 'p1').reveal.truth.images.truth, 'finale-2.webp');
  assert.ok(view(g, 'p1').reveal.truth.film.length > 0);
  assert.equal(view(g, 'p1').reveal.truth.secrets.length, 4);
});

test('插畫檔名要是圖檔名', () => {
  const S = require('../../../script-murder/scripts');
  const bad = JSON.parse(JSON.stringify(S.getScript('office-murder')));
  bad.acts[1].image = '../x.json';
  assert.throws(() => S.validate(bad), /image 要是圖檔名/);
  const bad2 = JSON.parse(JSON.stringify(S.getScript('office-murder')));
  bad2.truth.images = { other: 'a.webp' };
  assert.throws(() => S.validate(bad2), /truth\.images\.other 不合法/);
});

test('主持人視角：看得到所有手冊、線索與真相；其他人與觀戰者完全拿不到', () => {
  const g = E.createGame();
  E.setGm(g, 'gm');
  assert.equal(view(g, 'gm').gm, undefined, '大廳還沒有內容');
  E.startGame(g, PIDS, 0, () => 0.999);
  goto(g, 1, 'search');
  E.searchClue(g, 'p1', 'L1');

  const v = view(g, 'gm');
  assert.equal(v.me, null);
  assert.ok(!v.seats.some(s => s.playerId === 'gm'));
  assert.equal(v.gm.roles.length, 5);
  assert.equal(v.gm.roles.find(r => r.roleId === 'B').faction, 'killer');
  assert.deepEqual(Object.keys(v.gm.roles[0].book.mustSay), ['1', '2', '3', '4'], '之後幕次的必說也看得到');
  assert.ok(v.gm.clues.every(c => c.text));
  assert.equal(v.gm.clues.find(c => c.id === 'L1').owner, 'p1');
  assert.equal(v.gm.clues.find(c => c.id === 'L2').out, false);
  assert.ok(v.gm.truth.timeline.length > 5);

  for (const id of [...PIDS, null, 'stranger']) {
    const other = view(g, id);
    assert.equal(other.gmId, 'gm', '誰是主持人是公開的');
    assert.equal(other.gm, undefined);
    assert.ok(!JSON.stringify(other).includes('killer'));
  }
});

test('主持人視角：投票只看得到投了沒，看不到投給誰', () => {
  const g = E.createGame();
  E.setGm(g, 'gm');
  E.startGame(g, PIDS, 0, () => 0.999);
  goto(g, 1, 'poll');
  E.castPoll(g, 'p1', 'D');
  const roles = () => Object.fromEntries(view(g, 'gm').gm.roles.map(r => [r.playerId, r]));
  assert.equal(roles().p1.voted, true);
  assert.equal(roles().p2.voted, false);
  assert.equal(roles().p1.poll, undefined);
  while (g.phase !== 'vote') E.advance(g, 0);
  assert.equal(roles().p1.voted, false);
  E.castVote(g, 'p1', 'D');
  assert.equal(roles().p1.voted, true);
  assert.equal(roles().p1.vote, undefined);
});
