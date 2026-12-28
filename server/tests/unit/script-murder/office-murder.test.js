'use strict';

// 《辦公室謀殺案》這一本特有的規則：第四幕的記憶補頁、自動公開的襯衫鑑定、開場不爆雷

const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../../script-murder/engine');
const S = require('../../../script-murder/scripts');
const { buildView } = require('../../../script-murder/view');

const PIDS = ['p1', 'p2', 'p3', 'p4', 'p5'];
const SUSPECTS = ['A', 'B', 'C', 'D'];

function goto(act, step) {
  const g = E.createGame();
  E.startGame(g, PIDS, 0, () => 0.999);
  while (!(g.actIndex === act && g.step === step)) E.advance(g, 0);
  return g;
}
const cluesOf = (g, pid) => buildView(g, { viewerId: pid, names: {}, onlineIds: PIDS }).clues;
const memories = (g, pid) => cluesOf(g, pid).filter(c => /^M/.test(c.id));

test('記憶補頁：第四幕開始時四名嫌疑人各收到自己的一頁，別人連標題都看不到', () => {
  const before = goto(3, 'discuss');
  for (const pid of PIDS) assert.deepEqual(memories(before, pid), []);
  const g = goto(4, 'brief');
  for (const r of SUSPECTS) {
    const mine = memories(g, g.playerOf[r]);
    assert.deepEqual(mine.map(c => c.id), [`M${r}`]);
    assert.equal(mine[0].kind, 'memory');
    assert.ok(mine[0].text);
  }
  assert.deepEqual(memories(g, g.playerOf.DET), []);
  assert.deepEqual(memories(g, null), [], '觀戰者看不到');
});

test('記憶補頁：四頁長度接近，看閱讀時間猜不出誰是兇手', () => {
  const len = SUSPECTS.map(r => S.getScript('office-murder').clues.find(c => c.id === `M${r}`).text.replace(/\s/g, '').length);
  assert.ok(Math.max(...len) - Math.min(...len) <= 30, `長度 ${len.join('、')}`);
});

test('襯衫鑑定：陳志遠先拿走襯衫，第四幕仍會公開給所有人，而且不寫是誰的、在哪裡找到', () => {
  const g = goto(2, 'search');
  E.searchClue(g, g.playerOf.A, 'L7');
  while (!(g.actIndex === 4 && g.step === 'search')) E.advance(g, 0);
  for (const pid of PIDS) {
    const card = cluesOf(g, pid).find(c => c.id === 'F5');
    assert.ok(card.public && card.text);
    assert.ok(!/陳志遠|更衣室|置物櫃/.test(card.text));
  }
});

test('第二幕不會全指向陳志遠：只有血字寫到他，襯衫、借閱紀錄不寫是誰的，換衣服的證詞第三幕才給偵探', () => {
  const s = S.getScript('office-murder');
  const byId = id => s.clues.find(c => c.id === id);
  const named = s.clues.filter(c => c.act === 2 && /陳/.test(JSON.stringify(c))).map(c => c.id);
  assert.deepEqual(named, ['L8']);
  assert.ok(!/淡黃|嘔吐/.test(byId('L7').text), '襯衫上有嘔吐物，要等第四幕 F5 才知道');
  assert.equal(byId('D2').act, 3);
  const { mustSay } = s.roles.find(r => r.id === 'B').book;
  for (const r of s.roles.filter(x => x.suspect)) assert.ok(!mustSay[4].join('').includes(r.name), '林雅雯第四幕必說不直接講出名字');
});

test('秘密線索：四位嫌疑人各 2 張，到了那一幕就搜得到；抹布不寫是誰的', () => {
  const secrets = { A: ['L26', 'L28'], B: ['L22', 'L24'], C: ['L23', 'L25'], D: ['L21', 'L27'] };
  const { clues } = S.getScript('office-murder');
  for (const id of Object.values(secrets).flat()) {
    const c = clues.find(x => x.id === id);
    const g = goto(c.act, 'search');
    const det = g.playerOf.DET;
    E.searchClue(g, det, id);
    assert.ok(cluesOf(g, det).find(x => x.id === id).text, id);
    assert.equal(cluesOf(g, g.playerOf.A).find(x => x.id === id).text, undefined, `${id} 只有拿到的人看得到內容`);
    if (c.act > 1) assert.throws(() => E.searchClue(goto(c.act - 1, 'search'), det, id), { code: 'NO_CLUE' });
  }
  for (const r of S.getScript('office-murder').roles) assert.ok(!JSON.stringify(clues.find(c => c.id === 'L28')).includes(r.name));
});

test('張浩然的不在場證明：第三幕只知道會議暫停過，第四幕搜到 L29 才能證明他沒有離開', () => {
  const s = S.getScript('office-murder');
  const byId = id => s.clues.find(c => c.id === id);
  const stayed = /沒有離開/;
  assert.ok(byId('L25').rows.some(r => r.t === '18:35' && r.text.includes('暫停')));
  assert.match(byId('L29').text, stayed);
  assert.equal(byId('L29').act, 4);
  for (const c of s.clues.filter(x => x.location === 'meeting' && x.id !== 'L29')) assert.doesNotMatch(c.text, stayed, c.id);
  const { mustSay } = s.roles.find(r => r.id === 'C').book;
  assert.ok(!JSON.stringify(mustSay).includes('20:00'), '必說不能替他保證整場都在');
  const g = goto(4, 'search');
  E.searchClue(g, g.playerOf.DET, 'L29');
  assert.ok(cluesOf(g, g.playerOf.DET).find(c => c.id === 'L29').text);
});

test('第四幕：證明「先側躺嘔吐、後來才被翻面」的 L19 直接公開，不會被兇手拿走藏起來', () => {
  const g = goto(4, 'search');
  assert.throws(() => E.searchClue(g, g.playerOf.A, 'L19'));
  for (const pid of PIDS) assert.ok(cluesOf(g, pid).find(c => c.id === 'L19').text);
});

test('開場不爆雷：大廳、規則、序幕、幕名、偵探手冊與第三幕前的線索都不說「不致命」「都動過手」', () => {
  const s = S.getScript('office-murder');
  const det = s.roles.find(r => r.id === 'DET').book;
  const early = JSON.stringify([S.catalog(), S.publicScript(s), s.acts.slice(0, 4), { ...det, hints: null }, s.clues.filter(c => c.act < 4), s.voteNarration]);
  for (const word of ['下過手', '動過手', '致命', '致死量', '不知道自己']) assert.ok(!early.includes(word), `出現「${word}」`);
});

test('驗證：記憶只能用 privateTo 發給本人', () => {
  const s = S.getScript('office-murder');
  const withMemory = extra => ({ ...s, clues: s.clues.map(c => (c.id === 'MA' ? { ...c, ...extra } : c)) });
  assert.doesNotThrow(() => S.validate(withMemory({})));
  assert.throws(() => S.validate(withMemory({ privateTo: null, public: true })), /MA 是記憶/);
  assert.throws(() => S.validate(withMemory({ location: 'desk' })), /MA 是記憶/);
});

test('你要挖的：只問事情，不寫任何嫌疑人的名字', () => {
  const roles = S.getScript('office-murder').roles.filter(r => r.suspect);
  for (const r of roles) for (const line of r.book.dig) {
    for (const other of roles) assert.ok(!line.includes(other.name), `${r.name}：${line}`);
  }
});

test('建議：王建德不認識公司裡的人，建議只描述他看到的事，不寫嫌疑人的名字', () => {
  const roles = S.getScript('office-murder').roles;
  const { advice } = roles.find(r => r.id === 'D').book;
  for (const other of roles.filter(r => r.suspect)) for (const line of advice) assert.ok(!line.includes(other.name), line);
});

test('潑髒水：四人排成一圈，一人潑一個；王建德不認識林雅雯，不能寫出名字', () => {
  const roles = S.getScript('office-murder').roles;
  const targets = Object.fromEntries(roles.map(r => {
    const text = (r.book.smear ?? []).join('');
    return [r.id, roles.filter(o => text.includes(o.name)).map(o => o.id).join('')];
  }));
  assert.deepEqual(targets, { A: 'D', B: 'C', C: 'A', D: '', DET: '' });
  assert.match(roles.find(r => r.id === 'D').book.smear[0], /一位女士/);
  assert.equal(roles.find(r => r.id === 'DET').book.smear, undefined, '偵探不潑髒水');
});

test('潑髒水：前三幕只有本人看得到自己的', () => {
  const g = goto(3, 'discuss');
  for (const r of SUSPECTS) {
    const line = S.getScript('office-murder').roles.find(x => x.id === r).book.smear[0];
    for (const pid of PIDS) {
      const seen = JSON.stringify(buildView(g, { viewerId: pid, names: {}, onlineIds: PIDS })).includes(line);
      assert.equal(seen, pid === g.playerOf[r], `${r} 的髒水，${pid}`);
    }
  }
});

test('前三幕投票前要說出最懷疑誰：規則有寫，偵探每一幕都有提示；第四幕不要求', () => {
  const s = S.getScript('office-murder');
  assert.ok(s.rules.some(t => t.includes('最懷疑誰')));
  const { mustSay } = s.roles.find(r => r.id === 'DET').book;
  for (const act of [1, 2, 3]) assert.ok(mustSay[act].some(t => t.includes('最懷疑誰')), `第 ${act} 幕`);
  assert.ok(!mustSay[4].some(t => t.includes('最懷疑誰')));
});
