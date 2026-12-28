'use strict';

// 《辦公室謀殺案》這一本特有的規則：真兇與記憶補頁、自動公開的鑑定、陳志遠的假答案、開場不爆雷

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

test('真兇是林雅雯：手冊只留白、不說謊，19:10 不寫他趴著，也不寫他已經死了', () => {
  const s = S.getScript('office-murder');
  assert.equal(s.roles.find(r => r.faction === 'killer').id, 'B');
  const { memory } = s.roles.find(r => r.id === 'B').book;
  const at = t => memory.find(x => x.startsWith(t));
  assert.match(at('19:10'), /想不起來/);
  assert.doesNotMatch(at('19:10'), /臉朝下|趴|側躺|呼吸|死/);
  assert.match(at('19:30'), /臉朝下趴著/);
  assert.match(s.clues.find(c => c.id === 'MB').text, /側躺/);
  assert.match(s.clues.find(c => c.id === 'MA').text, /你走的時候，他側躺在地上，還活著/);
});

test('報案筆錄 D2：第三幕只給偵探，而且標成證詞，因為「臉朝下」是假的', () => {
  const d2 = S.getScript('office-murder').clues.find(c => c.id === 'D2');
  assert.deepEqual([d2.act, d2.privateTo, d2.kind], [3, 'DET', 'statement']);
  assert.match(d2.text, /林雅雯.*一進門就看到他臉朝下/);
});

test('照片鑑定 F6：林雅雯先拿走合照，第四幕仍會公開，而且不寫是從誰身上找到', () => {
  const g = goto(3, 'search');
  E.searchClue(g, g.playerOf.B, 'L10');
  while (!(g.actIndex === 4 && g.step === 'search')) E.advance(g, 0);
  for (const pid of PIDS) {
    const card = cluesOf(g, pid).find(c => c.id === 'F6');
    assert.ok(card.public && card.text);
    assert.ok(!/林雅雯|張浩然|包包|嫌疑人|身上|茶水間/.test(card.text));
  }
});

test('陳志遠的不在場證明只靠自己的必說，沒有任何線索替他作證', () => {
  const s = S.getScript('office-murder');
  const { mustSay } = s.roles.find(r => r.id === 'A').book;
  assert.ok(mustSay[4].some(t => t.includes('19:10') && t.includes('員工餐廳')));
  for (const c of s.clues.filter(x => x.id !== 'MA')) {
    const text = JSON.stringify(c);
    assert.ok(!(text.includes('陳志遠') && /餐廳|更衣室|側躺/.test(text)), c.id);
  }
});

test('第二幕不會全指向陳志遠：只有血字寫到他，而且不說破是不是嫁禍；襯衫、借閱紀錄不寫是誰的', () => {
  const s = S.getScript('office-murder');
  const byId = id => s.clues.find(c => c.id === id);
  const named = s.clues.filter(c => c.act === 2 && /陳/.test(JSON.stringify(c))).map(c => c.id);
  assert.deepEqual(named, ['L8']);
  assert.ok(!/淡黃|嘔吐/.test(byId('L7').text), '襯衫上有嘔吐物，要等第四幕 F5 才知道');
  assert.doesNotMatch(byId('L8').text, /被人|握著|嫁禍/, '是死前留言還是嫁禍，讓玩家自己吵');
  const { mustSay } = s.roles.find(r => r.id === 'B').book;
  for (const r of s.roles.filter(x => x.suspect)) assert.ok(!mustSay[4].join('').includes(r.name), '林雅雯第四幕必說不直接講出名字');
});

test('第四幕四個人都還可疑：張浩然承認受傷前見過他，王建德承認進過現場，會議記錄不再提早排除張浩然', () => {
  const s = S.getScript('office-murder');
  const say = id => s.roles.find(r => r.id === id).book.mustSay[4].join('');
  assert.match(say('C'), /17:25 我在辦公室見過李無義/);
  assert.match(say('D'), /18:30 我進過採購部辦公室.*合照.*丟在地上/);
  assert.equal(s.clues.find(c => c.id === 'L25').rows.at(-1).t, '18:50');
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

test('四個秘密分散在前三幕證明：王建德 → 林雅雯 → 張浩然和陳志遠，第四幕留給死因', () => {
  const s = S.getScript('office-murder');
  const proof = { L1: 1, L21: 1, L24: 2, L14: 3, L10: 3, L20: 3 };
  for (const [id, act] of Object.entries(proof)) {
    const c = s.clues.find(x => x.id === id);
    const loc = s.locations.find(l => l.id === c.location);
    assert.equal(Math.max(c.act, loc.fromAct), act, id);
  }
  // 便條只說在查什麼，不寫是誰，也不寫他能得到什麼好處
  assert.doesNotMatch(JSON.stringify(s.clues.find(c => c.id === 'L20')), /陳志遠|主管/);
  // 旁白要在開放的那一幕介紹隨身包
  const bag = s.acts.filter(a => a.narration.join('').includes('林雅雯的隨身包')).map(a => a.id);
  assert.deepEqual(bag, [2]);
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

test('第四幕：證明「先側躺嘔吐、合照被拿走、最後才被翻面」的 L19 直接公開，不會被兇手拿走藏起來', () => {
  const g = goto(4, 'search');
  assert.throws(() => E.searchClue(g, g.playerOf.A, 'L19'));
  for (const pid of PIDS) assert.match(cluesOf(g, pid).find(c => c.id === 'L19').text, /側躺.*長方形的空白.*劃過了這塊空白.*邊緣已經乾了一圈/);
});

test('證據不直接指名林雅雯：合照和保溫杯丟在公用的茶水間，不寫是誰的；她身上只搜得到藥袋', () => {
  const s = S.getScript('office-murder');
  const at = loc => s.clues.filter(c => c.location === loc).map(c => [c.id, c.act]);
  assert.deepEqual(at('bag'), [['L24', 2]]);
  assert.deepEqual(at('pantry'), [['L15', 2], ['L10', 3], ['L16', 4]]);
  for (const c of s.clues.filter(x => ['bag', 'pantry'].includes(x.location))) assert.doesNotMatch(c.title, /照片|合照|杯|藥/, c.id);
  for (const id of ['L15', 'L16', 'L18', 'L19', 'F3', 'F4', 'F5', 'F6']) {
    assert.doesNotMatch(JSON.stringify(s.clues.find(c => c.id === id)), /林雅雯|妻子|隨身包/, id);
  }
  // 合照背面的字讓林雅雯和張浩然都有理由拿走
  assert.match(s.clues.find(c => c.id === 'L10').hand, /林雅雯.*張浩然/);
  assert.throws(() => E.searchClue(goto(3, 'search'), 'p1', 'L16'), { code: 'NO_CLUE' });
  const g = goto(4, 'search');
  E.searchClue(g, 'p1', 'L16');
  assert.match(cluesOf(g, 'p1').find(c => c.id === 'L16').text, /保溫杯/);
});

test('開場不爆雷：大廳、規則、序幕、幕名、偵探手冊與第三幕前的線索都不說「不致命」「都動過手」', () => {
  const s = S.getScript('office-murder');
  const det = s.roles.find(r => r.id === 'DET').book;
  const early = JSON.stringify([S.catalog(), S.publicScript(s), s.acts.slice(0, 4), { ...det, hints: null }, s.clues.filter(c => c.act < 4), s.voteNarration]);
  for (const word of ['下過手', '動過手', '致命', '致死量', '不知道自己']) assert.ok(!early.includes(word), `出現「${word}」`);
});

test('員工誠信條款：自我介紹前公布給全桌，寫明禁止婚外情與賄賂；開場旁白不直接點名', () => {
  const s = S.getScript('office-murder');
  const g = goto(0, 'brief');
  assert.equal(E.briefItem(g).clueId, 'P0');
  for (const viewerId of [...PIDS, null]) {
    const card = buildView(g, { viewerId, names: {}, onlineIds: PIDS }).clues.find(c => c.id === 'P0');
    assert.deepEqual(card.rows.map(r => r.t), ['第一條', '第二條', '第三條', '第四條'], String(viewerId));
    assert.match(card.rows[2].text, /婚外情/);
    assert.match(card.rows[3].text, /賄賂/);
  }
  assert.doesNotMatch(JSON.stringify([s.background, s.prologue]), /婚外情|賄賂/);
  assert.match(s.background, /誠信條款/);
  assert.ok(s.prologue.some(t => t.includes('誠信條款')));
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

test('每個人都確定知道另一個人的秘密，四人排成一圈，而且只有本人看得到', () => {
  const { roles, clues } = S.getScript('office-murder');
  const book = id => roles.find(r => r.id === id).book;
  // 重要訊息標記 ==…== 裡寫的就是那個秘密
  const known = {
    A: /==[^=]*王建德一直塞錢給李無義[^=]*==/,
    B: /==陳志遠是總公司稽核室的人[^=]*==/,
    C: /==林雅雯在他的咖啡裡下了安眠藥==/,
    D: /==我們經理跟別人的太太[^=]*把柄在我手上[^=]*==/,
  };
  const g = goto(1, 'discuss');
  for (const [r, re] of Object.entries(known)) {
    for (const pid of PIDS) {
      const seen = JSON.stringify(buildView(g, { viewerId: pid, names: {}, onlineIds: PIDS }).me.book);
      assert.equal(re.test(seen), pid === g.playerOf[r], `${r} 知道的秘密，${pid}`);
    }
  }
  // 張浩然看到藥袋的那一刻，林雅雯的手冊也要對得上
  for (const id of ['B', 'C']) assert.match(book(id).memory.find(x => x.startsWith('17:05')), /包包拿面紙/);
  // 中午那通電話不在死者的手機紀錄裡，所以要用辦公室電話；王建德不知道對方是誰的太太
  const call = book('D').knowledge.find(x => x.startsWith('今天中午'));
  assert.match(call, /用辦公室電話打給你/);
  assert.doesNotMatch(call, /張浩然|林雅雯|我太太/);
  for (const id of ['L5', 'L5D']) assert.equal(clues.find(c => c.id === id).rows[0].t, '17:50');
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

test('偵探主持問話：是警方派來的刑警，序幕先介紹自己，之後每一幕先說出題目，再請大家說必說', () => {
  const s = S.getScript('office-murder');
  const det = s.roles.find(r => r.id === 'DET');
  assert.match(det.title, /警方.*刑警/);
  assert.match(det.book.mustSay[0].join(''), /刑警.*今晚的經過先不談/);
  const topics = {
    1: '今晚為什麼在這？17:00 到 18:20 在哪、看到誰？',
    2: '藥是誰下的？誰去過二樓、做了什麼？',
    3: '兩處傷怎麼來的？18:20 之後各自在哪？',
    4: '誰進過辦公室、做了什麼？誰殺了他？',
  };
  for (const [act, topic] of Object.entries(topics)) {
    assert.ok(det.book.mustSay[act][0].includes(topic), `第 ${act} 幕`);
    assert.match(det.book.mustSay[act][1], /必說/);
  }
  assert.ok(s.rules.some(t => t.includes('這個之後再說')));
  // 題目由偵探口頭問：畫面上大家都看得到的旁白、規則、線索都不列出來
  const shared = JSON.stringify([S.publicScript(s), s.acts, s.clues]);
  for (const topic of Object.values(topics)) assert.ok(!shared.includes(topic), topic);
});

test('前三幕投票前要說出最懷疑誰：規則有寫，偵探每一幕都有提醒；第四幕不要求', () => {
  const s = S.getScript('office-murder');
  assert.ok(s.rules.some(t => t.includes('最懷疑誰')));
  const { cues } = s.roles.find(r => r.id === 'DET').book;
  for (const act of [1, 2, 3]) assert.ok(cues[act].some(t => t.includes('最懷疑誰')), `第 ${act} 幕`);
  assert.ok(!cues[4].some(t => t.includes('最懷疑誰')));
});
