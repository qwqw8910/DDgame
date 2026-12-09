'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../werewolf/gameLogic');
const IX = require('../../../werewolf/interactions');

const ids = n => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const humans = n => ids(n).map(id => ({ id, nickname: id.toUpperCase() }));
const R12 = ['wolf', 'wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'guard', 'villager', 'villager', 'villager', 'villager'];
const zero = () => 0;
const ALL = ids(12);

// p1..p4 狼、p5 預言家、p6 女巫、p7 獵人、p8 守衛、p9..p12 平民
function mk(settings = {}) {
  const game = L.createLobby(settings);
  L.startGame(game, humans(12));
  game.seats.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  game.seats.forEach((s, i) => { s.seatNo = i + 1; s.role = R12[i]; });
  return game;
}
const toNight = (game) => { L.advance(game, zero); return game.night.startsAt + 1; }; // 回傳入夜倒數結束後的時間
const toStep = (game, step) => { while (L.currentStep(game).step !== step) L.advance(game, zero); };
const die = (game, id) => { L.seatOf(game, id).alive = false; };
const sorted = a => [...a].sort();

test('isGhost：出局、遺言／開槍結束後才算；遺言中與佇列中都不算', () => {
  const game = mk();
  game.phase = 'speak';
  assert.equal(L.isGhost(game, 'p9'), false, '活人不是幽靈');
  die(game, 'p9'); die(game, 'p10');
  assert.equal(L.isGhost(game, 'p9'), true);
  game.phase = 'lastwords'; game.actorId = 'p10'; game.queue = [{ type: 'hunter', id: 'p10' }, { type: 'lastwords', id: 'p9' }];
  assert.equal(L.isGhost(game, 'p10'), false, '正在遺言');
  assert.equal(L.isGhost(game, 'p9'), false, '還在佇列裡');
  game.queue = []; game.actorId = null; game.phase = 'speak';
  assert.equal(L.isGhost(game, 'p10'), true, '遺言結束後開放');
  L.seatOf(game, 'p9').left = true;
  assert.equal(L.isGhost(game, 'p9'), false, '離開的人不算');
  const lobby = L.createLobby();
  assert.equal(L.isGhost(lobby, 'p1'), false);
});

test('大廳是遊樂場：所有人都收得到，房主關閉丟東西也不影響大廳', () => {
  const game = L.createLobby({ throwMode: 'off' });
  const lobby = ['a', 'b', 'c'];
  for (const kind of ['head', 'emote', 'throw', 'fuel']) {
    assert.deepEqual(sorted(IX.interactionAudience(game, 'a', kind, lobby, { target: 'b' })), lobby, kind);
  }
  assert.deepEqual(IX.interactionAudience(game, 'x', 'emote', lobby), [], '不在房內的人（例如觀戰者）');
  assert.deepEqual(IX.interactionAudience(game, 'a', 'ghost-chat', lobby), [], '大廳沒有幽靈');
});

test('發牌階段：全部丟棄', () => {
  const game = mk();
  for (const kind of IX.KINDS) assert.deepEqual(IX.interactionAudience(game, 'p1', kind, ALL, { target: 'p2' }), [], kind);
});

test('夜晚：入夜倒數全部丟棄；只有目前步驟的狼能送，且只給狼與幽靈', () => {
  const game = mk();
  const after = toNight(game);
  assert.deepEqual(IX.interactionAudience(game, 'p1', 'emote', ALL, { now: after - 5 }), [], '入夜倒數中');
  // 先讓 p9 變幽靈（沒遺言）
  die(game, 'p9');
  toStep(game, 'wolves');
  const wolves = ['p1', 'p2', 'p3', 'p4'];
  assert.deepEqual(sorted(IX.interactionAudience(game, 'p1', 'emote', ALL, { now: after })), sorted([...wolves, 'p9']), '狼 + 幽靈');
  assert.deepEqual(sorted(IX.interactionAudience(game, 'p1', 'head', ALL, { now: after })), sorted([...wolves, 'p9']));
  for (const kind of ['throw', 'fuel']) assert.deepEqual(IX.interactionAudience(game, 'p1', kind, ALL, { now: after, target: 'p10' }), [], `夜晚不能 ${kind}`);
  for (const id of ['p5', 'p6', 'p7', 'p8', 'p10', 'p11']) {
    assert.deepEqual(IX.interactionAudience(game, id, 'emote', ALL, { now: after }), [], `${id} 狼人步驟不是狼，丟棄`);
  }
  // 死掉的狼不算收件人也不能送
  die(game, 'p2');
  const afterDeath = IX.interactionAudience(game, 'p1', 'emote', ALL, { now: after });
  assert.deepEqual(sorted(afterDeath), sorted(['p1', 'p3', 'p4', 'p9', 'p2']), '出局的狼變成幽靈，只以幽靈身份收到');
  assert.deepEqual(sorted(IX.interactionAudience(game, 'p2', 'emote', ALL, { now: after })), sorted(['p2', 'p9']), '出局的狼送的只給幽靈');
  // 其他步驟：狼送的丟棄；預言家等神職自己送的也丟棄（他們的選擇由伺服器另外給幽靈）
  toStep(game, 'witch');
  assert.deepEqual(IX.interactionAudience(game, 'p1', 'emote', ALL, { now: after }), [], '女巫步驟，狼送的丟棄');
  assert.deepEqual(IX.interactionAudience(game, 'p6', 'emote', ALL, { now: after }), [], '女巫自己送的也丟棄');
  toStep(game, 'seer');
  assert.deepEqual(IX.interactionAudience(game, 'p5', 'head', ALL, { now: after }), []);
});

test('白天：活人的轉頭、動作、添柴給所有人；丟東西依房主設定與目標檢查', () => {
  const game = mk();
  game.phase = 'speak'; game.speak = { kind: 'speak', order: ids(12), idx: 3 }; // p4 發言
  for (const kind of ['head', 'emote', 'fuel']) assert.deepEqual(sorted(IX.interactionAudience(game, 'p9', kind, ALL)), sorted(ALL), kind);
  assert.deepEqual(sorted(IX.interactionAudience(game, 'p9', 'throw', ALL, { target: 'p10' })), sorted(ALL));
  assert.deepEqual(IX.interactionAudience(game, 'p9', 'throw', ALL, { target: 'p9' }), [], '不能丟自己');
  assert.deepEqual(IX.interactionAudience(game, 'p9', 'throw', ALL, { target: 'nobody' }), [], '目標不存在');
  die(game, 'p10');
  assert.deepEqual(IX.interactionAudience(game, 'p9', 'throw', ALL, { target: 'p10' }), [], '目標已出局');

  game.settings.throwMode = 'no-speaker';
  assert.deepEqual(IX.interactionAudience(game, 'p9', 'throw', ALL, { target: 'p4' }), [], '不能丟正在發言的人');
  assert.equal(IX.interactionAudience(game, 'p9', 'throw', ALL, { target: 'p5' }).length, 12, '丟別人沒問題');
  game.settings.throwMode = 'off';
  assert.deepEqual(IX.interactionAudience(game, 'p9', 'throw', ALL, { target: 'p5' }), [], '整場關閉');
  assert.equal(IX.interactionAudience(game, 'p9', 'emote', ALL).length, 12, '動作不受影響');
});

test('遺言：發言者可以做動作給活人看，不能丟東西、添柴；等待中的出局者全部丟棄', () => {
  const game = mk();
  die(game, 'p9'); die(game, 'p10');
  game.phase = 'lastwords'; game.actorId = 'p9'; game.queue = [{ type: 'lastwords', id: 'p10' }];
  assert.deepEqual(sorted(IX.interactionAudience(game, 'p9', 'emote', ALL)), sorted(ALL));
  assert.deepEqual(sorted(IX.interactionAudience(game, 'p9', 'head', ALL)), sorted(ALL));
  assert.deepEqual(IX.interactionAudience(game, 'p9', 'throw', ALL, { target: 'p1' }), []);
  assert.deepEqual(IX.interactionAudience(game, 'p9', 'fuel', ALL), []);
  assert.deepEqual(IX.interactionAudience(game, 'p10', 'emote', ALL), [], '還在等遺言，不是幽靈也不是發言者');
  assert.deepEqual(IX.interactionAudience(game, 'p9', 'ghost-chat', ALL), [], '遺言中沒有幽靈頻道');
  // 活人可以丟正在遺言的人（他站在台上）
  assert.equal(IX.interactionAudience(game, 'p1', 'throw', ALL, { target: 'p9' }).length, 12);
});

test('幽靈：動作只給幽靈、不能丟東西；幽靈頻道只給幽靈；deadSeeAll 不影響', () => {
  for (const deadSeeAll of [false, true]) {
    const game = mk({ deadSeeAll });
    die(game, 'p9'); die(game, 'p10');
    game.phase = 'speak'; game.speak = { kind: 'speak', order: ids(12), idx: 0 };
    const ghosts = sorted(['p9', 'p10']);
    for (const kind of ['head', 'emote']) assert.deepEqual(sorted(IX.interactionAudience(game, 'p9', kind, ALL)), ghosts, `${kind} deadSeeAll=${deadSeeAll}`);
    assert.deepEqual(IX.interactionAudience(game, 'p9', 'throw', ALL, { target: 'p1' }), []);
    assert.deepEqual(IX.interactionAudience(game, 'p9', 'fuel', ALL), []);
    assert.deepEqual(sorted(IX.interactionAudience(game, 'p9', 'ghost-chat', ALL)), ghosts);
    assert.deepEqual(IX.interactionAudience(game, 'p1', 'ghost-chat', ALL), [], '活人不能送幽靈頻道');
    // 夜晚：幽靈照樣只送給幽靈
    game.phase = 'night'; game.night = { steps: [{ step: 'guard', role: 'guard' }], idx: 0, startsAt: 0, picks: {} };
    assert.deepEqual(sorted(IX.interactionAudience(game, 'p10', 'emote', ALL, { now: 5 })), ghosts);
  }
});

test('觀戰者：不在收件候選（呼叫端只傳玩家 id）時，一律丟棄', () => {
  const game = mk();
  game.phase = 'speak'; game.speak = { kind: 'speak', order: ids(12), idx: 0 };
  for (const kind of IX.KINDS) assert.deepEqual(IX.interactionAudience(game, 'spectator-1', kind, ALL, { target: 'p1' }), [], kind);
  // 收件人也不會包含觀戰者
  assert.ok(!IX.interactionAudience(game, 'p9', 'emote', ALL).includes('spectator-1'));
});

test('結算後：身份都攤開了，所有人都能互動', () => {
  const game = mk();
  game.phase = 'finished'; die(game, 'p9');
  assert.equal(IX.interactionAudience(game, 'p9', 'emote', ALL).length, 12);
  assert.equal(IX.interactionAudience(game, 'p1', 'throw', ALL, { target: 'p2' }).length, 12);
});

test('dispatch：驗證 payload、轉頭不回送自己', () => {
  const game = mk();
  game.phase = 'speak'; game.speak = { kind: 'speak', order: ids(12), idx: 0 };
  assert.equal(IX.dispatch(game, 'p9', 'emote', { name: 'explode' }, ALL, 1000), null);
  assert.equal(IX.dispatch(game, 'p9', 'throw', { item: 'bomb', target: 'p1' }, ALL, 1000), null);
  assert.equal(IX.dispatch(game, 'p9', 'head', { target: 'nobody' }, ALL, 1000), null);
  assert.equal(IX.dispatch(game, 'p9', 'ghost-chat', { text: '   ' }, ALL, 1000), null);
  assert.equal(IX.dispatch(game, 'p9', 'nope', {}, ALL, 1000), null);
  const h = IX.dispatch(game, 'p9', 'head', { target: 'p3' }, ALL, 1000);
  assert.ok(!h.to.includes('p9') && h.to.length === 11);
  assert.deepEqual(h.event, { kind: 'head', from: 'p9', at: 1000, target: 'p3' });
  assert.equal(IX.dispatch(game, 'p9', 'head', { target: null }, ALL, 2000).event.target, null, '看營火');
});

test('冷卻：head 每秒最多 4 次、emote 2 秒、throw 5 秒＋同目標 2 秒、fuel 10 秒', () => {
  const game = mk();
  game.phase = 'speak'; game.speak = { kind: 'speak', order: ids(12), idx: 5 };
  const send = (id, kind, payload, t) => IX.dispatch(game, id, kind, payload, ALL, t);

  assert.ok(send('p9', 'head', { target: 'p1' }, 1000));
  assert.equal(send('p9', 'head', { target: 'p2' }, 1100), null);
  assert.ok(send('p9', 'head', { target: 'p2' }, 1260));
  assert.ok(send('p10', 'head', { target: 'p2' }, 1100), '別人不受影響');

  assert.ok(send('p9', 'emote', { name: 'laugh' }, 1000));
  assert.equal(send('p9', 'emote', { name: 'raise' }, 2900), null);
  assert.ok(send('p9', 'emote', { name: 'raise' }, 3001));

  assert.ok(send('p9', 'throw', { item: 'tomato', target: 'p1' }, 1000));
  assert.equal(send('p9', 'throw', { item: 'flower', target: 'p2' }, 5900), null, '5 秒冷卻');
  assert.ok(send('p9', 'throw', { item: 'flower', target: 'p2' }, 6001));
  assert.equal(send('p10', 'throw', { item: 'slipper', target: 'p2' }, 6500), null, '同一目標 2 秒內只能被砸一次');
  assert.equal(send('p10', 'throw', { item: 'slipper', target: 'p2' }, 6500), null);
  assert.ok(send('p10', 'throw', { item: 'slipper', target: 'p2' }, 8100), '2 秒後可以');
  assert.ok(send('p11', 'throw', { item: 'slipper', target: 'p3' }, 6500), '別的目標可以');

  assert.ok(send('p9', 'fuel', {}, 1000));
  assert.equal(send('p9', 'fuel', {}, 10900), null);
  assert.ok(send('p9', 'fuel', {}, 11001));
});

test('冷卻：被丟棄的事件不會消耗冷卻', () => {
  const game = mk();
  game.settings.throwMode = 'off';
  game.phase = 'speak'; game.speak = { kind: 'speak', order: ids(12), idx: 5 };
  assert.equal(IX.dispatch(game, 'p9', 'throw', { item: 'tomato', target: 'p1' }, ALL, 1000), null);
  game.settings.throwMode = 'all';
  assert.ok(IX.dispatch(game, 'p9', 'throw', { item: 'tomato', target: 'p1' }, ALL, 1010), '關閉時被丟棄的不算冷卻');
});

test('房主設定：throwMode 白名單', () => {
  assert.equal(L.normalizeSettings({}).throwMode, 'all');
  assert.equal(L.normalizeSettings({ throwMode: 'off' }).throwMode, 'off');
  assert.equal(L.normalizeSettings({ throwMode: 'no-speaker' }).throwMode, 'no-speaker');
  assert.equal(L.normalizeSettings({ throwMode: 'chaos' }).throwMode, 'all');
  const game = L.createLobby();
  L.setSettings(game, { throwMode: 'off' });
  assert.equal(game.settings.throwMode, 'off');
});

test('幽靈夜視：只有具幽靈資格的人拿到 me.ghost，內容是誰睜眼、誰選了誰，沒有查驗結果', () => {
  const game = mk();
  L.advance(game, zero);
  toStep(game, 'wolves');
  L.nightAct(game, 'p1', { target: 'p9' });
  die(game, 'p10'); // 沒遺言的出局者 = 幽靈
  const g = L.buildView(game, 'p10').me.ghost;
  assert.deepEqual(g.wake, { step: 'wolves', ids: ['p1', 'p2', 'p3', 'p4'] });
  assert.deepEqual(g.picks.p1, { step: 'wolves', act: 'kill', target: 'p9' });
  toStep(game, 'seer');
  L.nightAct(game, 'p5', { target: 'p1' });
  const g2 = L.buildView(game, 'p10').me.ghost;
  assert.deepEqual(g2.picks.p5, { step: 'seer', act: 'check', target: 'p1' }, '只有誰查了誰');
  assert.ok(!('isWolf' in g2.picks.p5));
  for (const id of ['p1', 'p5', 'p9', 'p11']) assert.equal(L.buildView(game, id).me.ghost, null, `${id} 活人看不到`);
  assert.equal(L.buildView(game, null).me, null, '觀戰者沒有 me');
  // 遺言佇列中的出局者還不是幽靈
  die(game, 'p11'); game.queue = [{ type: 'lastwords', id: 'p11' }];
  assert.equal(L.buildView(game, 'p11').me.ghost, null);
  assert.equal(JSON.stringify(L.buildView(game, 'p11')).includes('"picks"'), false, '遺言前的出局者視圖沒有夜間事件');
});

test('大廳不能丟自己，其他互動不受影響', () => {
  const game = L.createLobby();
  const lobby = ['a', 'b', 'c'];
  assert.deepEqual(IX.interactionAudience(game, 'a', 'throw', lobby, { target: 'a' }), [], '丟自己');
  assert.equal(IX.interactionAudience(game, 'a', 'throw', lobby, { target: 'b' }).length, 3);
  assert.equal(IX.interactionAudience(game, 'a', 'emote', lobby).length, 3);
  assert.equal(IX.dispatch(game, 'a', 'throw', { item: 'tomato', target: 'a' }, lobby, 1000), null);
  assert.ok(IX.dispatch(game, 'a', 'throw', { item: 'tomato', target: 'b' }, lobby, 1010), '被擋掉的不消耗冷卻');
});

test('幽靈頻道歷史：只有具幽靈資格者的 buildView 拿得到 me.ghostChat，最多 60 則', () => {
  const game = mk();
  die(game, 'p10');                       // 沒遺言的出局者 = 幽靈
  die(game, 'p11'); game.queue = [{ type: 'lastwords', id: 'p11' }]; // 還在遺言佇列
  game.phase = 'speak'; game.speak = { kind: 'speak', order: ids(12), idx: 0 };
  for (let i = 0; i < 70; i++) game.ghostChat.push({ id: i + 1, from: 'p10', text: `m${i}`, at: i });
  const g = L.buildView(game, 'p10').me.ghostChat;
  assert.equal(g.length, L.GHOST_CHAT_CAP);
  assert.equal(g[g.length - 1].text, 'm69');
  assert.equal(L.buildView(game, 'p1').me.ghostChat, null, '活人');
  assert.equal(L.buildView(game, 'p11').me.ghostChat, null, '還在遺言佇列中的出局者');
  assert.equal(L.buildView(game, null).me, null, '觀戰者沒有 me');
  for (const v of [L.buildView(game, 'p1'), L.buildView(game, 'p11'), L.buildView(game, null)]) {
    assert.ok(!JSON.stringify(v).includes('m69'), '任何非幽靈的視圖都不含幽靈頻道內容');
  }
  L.resetToLobby(game);
  assert.deepEqual(game.ghostChat, [], '回大廳後清空');
});
