// ================================================================
//  默契字囊團：字元風暴 — 整合測試（真 socket.io + 記憶體假 DB）
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/character-storm.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { makeTableDb } = require('../helpers/tableDb');
const { startServer, until, sleep } = require('../helpers/socketRoom');
const { registerNamespace } = require('../../character-storm/index');
const { config } = require('../../character-storm/config');

const APP = 'character-storm';
const word = (id, text, bank) => ({ id, word: text, category: '測試', author: '小明', aliases: null, is_active: true, weekday_bank: bank });
let server;

before(async () => {
  const db = makeTableDb({
    character_storm_words: [
      ...['月亮', '海洋', '蘋果', '火車', '書包', '雨傘'].map((w, i) => word(i + 1, w, 0)),
      word(50, '獨角獸', 5), // 只有一題的主題
    ],
  });
  server = await startServer({ path: '/character-storm', appId: APP, register: io => { registerNamespace(io, db); } });
});
after(() => server.close());

async function makeRoom(roomId, names) {
  const host = await server.create(roomId, names[0], { maxPlayers: 12 });
  const ps = [host];
  for (const n of names.slice(1)) ps.push(await server.join(roomId, n));
  const emit = (p, ev, data = {}) => p.send(`cs:${ev}`, { roomId, ...data });

  // 目前這一題的猜題者與提示者（看 cs:round1-start）
  const cast = () => {
    const { players } = ps[0].last('cs:round1-start');
    const guesserId = players.find(p => p.role === 'guesser').id;
    return { guesser: ps.find(p => p.id === guesserId), providers: ps.filter(p => p.id !== guesserId) };
  };
  async function start(event = 'start', data) {
    ps.forEach(p => p.clear());
    emit(ps[0], event, data);
    await Promise.all(ps.map(p => p.wait('cs:timer')));
    return cast();
  }
  // 提示者全部出牌，等結果
  async function hintAll(providers, round = 1) {
    providers.forEach((p, i) => emit(p, 'submit-hint', { text: '甲乙丙丁'[i] }));
    await Promise.all(ps.map(p => p.wait(`cs:round${round}-result`)));
  }
  return { ps, emit, cast, start, hintAll };
}

test('完整一局：開局 → 提示 → 猜錯進第二輪 → 猜對 → 換人 → 全部猜過 → 結算 → 再一局', async () => {
  const { ps, emit, cast, start, hintAll } = await makeRoom('CS0001', ['a', 'b', 'c']);
  const [a, b] = ps;
  emit(b, 'start');
  assert.equal((await b.wait('cs:error')).code, 'FORBIDDEN');

  const { guesser, providers } = await start();
  assert.equal(a.last('cs:round1-start').roundNumber, 1);
  assert.equal(guesser.last('cs:role-assigned').role, 'guesser');
  assert.equal(guesser.of('cs:word-revealed').length, 0, '猜題者看不到題目');
  const answer = providers[0].last('cs:word-revealed').word;
  assert.equal(providers[1].last('cs:word-revealed').word, answer);
  assert.ok(Number.isInteger(guesser.last('cs:word-used').id));
  assert.ok(a.last('cs:timer').remainingMs > 80000);

  emit(providers[0], 'submit-hint', { text: answer[0] });
  assert.equal((await providers[0].wait('cs:error')).code, 'INVALID_HINT');
  emit(providers[0], 'submit-hint', { text: '甲' });
  assert.deepEqual((await guesser.wait('cs:hint-progress')).submittedIds, [providers[0].id]);
  assert.equal(guesser.of('cs:round1-result').length, 0);
  emit(providers[1], 'submit-hint', { text: '甲' });

  const seen = await guesser.wait('cs:round1-result');
  assert.equal('hintsProvider' in seen, false, '猜題者拿不到原文');
  assert.equal('symbolMap' in seen, false, '猜題者拿不到符號對照表');
  assert.equal(seen.wordLength, [...answer].length);
  assert.equal(JSON.stringify(seen.hints).includes('甲'), false, '撞字換成符號');
  const provided = await providers[0].wait('cs:round1-result');
  assert.equal(provided.hintsProvider.length, 2);
  assert.ok(provided.symbolMap['甲']);

  emit(providers[0], 'submit-guess', { answer }); // 不是猜題者：忽略
  emit(guesser, 'submit-guess', { answer: '錯了' });
  const wrong = await a.wait('cs:guess-result');
  assert.equal(wrong.correct, false);
  assert.equal(wrong.word, null, '第一輪猜錯不公布答案');
  assert.equal(wrong.wasRound2, false);

  await a.wait('cs:round2-start');
  assert.equal((await providers[0].wait('cs:role-assigned', d => d.quota === 4)).quota, 4);
  await hintAll(providers, 2);
  emit(guesser, 'submit-guess', { answer: ` ${answer} ` });
  const right = await a.wait('cs:guess-result', d => d.correct);
  assert.equal(right.word, answer);
  assert.equal(right.wasRound2, true);
  assert.deepEqual(right.collisions.map(c => c.char), ['甲']);

  // 剩下兩題第一輪就猜對
  const guessers = [guesser.id];
  const words = [answer];
  for (let n = 2; n <= 3; n++) {
    ps.forEach(p => p.clear());
    emit(b, 'next-round'); // 不是房主：忽略
    emit(a, 'next-round');
    await Promise.all(ps.map(p => p.wait('cs:timer')));
    assert.equal(a.of('cs:round1-start').length, 1);
    assert.equal(a.last('cs:round1-start').roundNumber, n);
    const turn = cast();
    guessers.push(turn.guesser.id);
    words.push(turn.providers[0].last('cs:word-revealed').word);
    await hintAll(turn.providers);
    emit(turn.guesser, 'submit-guess', { answer: words.at(-1) });
    assert.equal((await a.wait('cs:guess-result')).correct, true);
  }
  assert.equal(new Set(guessers).size, 3, '每個人都猜過一次');
  assert.equal(new Set(words).size, 3, '題目不重複');

  emit(a, 'next-round');
  assert.equal((await b.wait('cs:finished')).players.length, 3);
  await start('continue');
  assert.equal(a.last('cs:round1-start').roundNumber, 1);
  emit(a, 'end-game');
  await b.wait('cs:finished');
});

test('斷線重連：提示者拿回題目與進度，猜題者拿回結果但沒有原文', async () => {
  const { ps, emit, start } = await makeRoom('CS0002', ['a2', 'b2', 'c2', 'd2']);
  const { guesser, providers } = await start();
  const answer = providers[0].last('cs:word-revealed').word;
  emit(providers[0], 'submit-hint', { text: '甲' });
  await guesser.wait('cs:hint-progress');

  providers[0].socket.close();
  const back = await server.join('CS0002', providers[0].name);
  assert.equal(back.last('room:join-ack').type, 'reconnect');
  assert.equal(back.last('room:join-ack').gameState.roundPhase, 'round1');
  assert.deepEqual((await back.wait('cs:hint-progress')).submittedIds, [back.id]);
  assert.equal(back.last('cs:word-revealed').word, answer);
  assert.equal(back.last('cs:role-assigned').role, providers[0].last('cs:role-assigned').role);
  assert.ok(back.last('cs:timer').remainingMs > 0);

  // 其他人都送出、有一位斷線 → 不等斷線的人
  emit(providers[1], 'submit-hint', { text: '乙' });
  await guesser.wait('cs:hint-progress', d => d.submittedIds.length === 2);
  providers[2].socket.close();
  await guesser.wait('cs:round1-result');

  guesser.socket.close();
  const guesserBack = await server.join('CS0002', guesser.name);
  const result = await guesserBack.wait('cs:round1-result');
  assert.equal('hintsProvider' in result, false);
  assert.equal('symbolMap' in result, false, '重連補發也不能帶對照表');
  await guesserBack.wait('cs:timer');
  const events = guesserBack.log.map(x => x.ev);
  assert.ok(events.indexOf('cs:timer') > events.indexOf('cs:round1-result'), '倒數要在結果之後送，前端才不會被重置');
  assert.equal(guesserBack.of('cs:word-revealed').length, 0);

  emit(guesserBack, 'submit-guess', { answer });
  assert.equal((await back.wait('cs:guess-result')).correct, true);
  assert.equal(ps.length, 4);
});

test('猜題者離開：本題作廢；房主離開後由新房主按下一位', async () => {
  const { ps, emit, start } = await makeRoom('CS0003', ['a3', 'b3', 'c3', 'd3']);
  const { guesser, providers } = await start();
  guesser.send('room:leave');
  const skipped = await providers[0].wait('cs:guess-result');
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.word, providers[0].last('cs:word-revealed').word);

  let rest = providers;
  let hostId = guesser === ps[0] ? (await rest[0].wait('room:host-changed')).newHostId : ps[0].id;
  const oldHost = rest.find(p => p.id === hostId);
  rest = rest.filter(p => p !== oldHost);
  rest.forEach(p => p.clear());
  oldHost.send('room:leave');
  hostId = (await rest[0].wait('room:host-changed')).newHostId;
  emit(rest.find(p => p.id === hostId), 'next-round');
  const { players } = await rest[0].wait('cs:round1-start');
  assert.deepEqual(players.map(p => p.id).sort(), rest.map(p => p.id).sort());
  assert.equal(players.filter(p => p.role === 'guesser').length, 1);
});

test('觀戰者：不能出牌但可以丟反應，揭曉時可以升為玩家', async () => {
  const { ps, emit, start, hintAll } = await makeRoom('CS0004', ['a4', 'b4', 'c4']);
  const { guesser, providers } = await start();
  const watcher = await server.join('CS0004', 'watcher');
  assert.equal(watcher.last('room:join-ack').type, 'spectator');
  assert.equal(watcher.of('cs:word-revealed').length, 0);

  emit(watcher, 'submit-hint', { text: '甲' });
  watcher.send('room:spectator-join');
  assert.equal((await watcher.wait('room:error')).code, 'JOIN_FAILED');
  emit(watcher, 'react', { toPlayerId: guesser.id, emoji: '🔥' });
  assert.deepEqual(await guesser.wait('cs:react'), { fromPlayerId: watcher.id, toPlayerId: guesser.id, emoji: '🔥' });
  assert.equal(guesser.of('cs:hint-progress').length, 0);

  await hintAll(providers);
  emit(guesser, 'submit-guess', { answer: providers[0].last('cs:word-revealed').word });
  await watcher.wait('cs:guess-result');
  watcher.send('room:spectator-join');
  await until(() => watcher.last('room:join-ack').type === 'player', '升為玩家');
  ps.forEach(p => p.clear());
  emit(ps[0], 'next-round');
  assert.ok((await watcher.wait('cs:round1-start')).players.some(p => p.id === watcher.id));
  await watcher.wait('cs:role-assigned');
});

test('題庫用完：房主可以重複出題，也可以結束', async () => {
  const { ps, emit, start } = await makeRoom('CS0005', ['a5', 'b5']);
  const [a, b] = ps;
  assert.equal(a.last('room:join-ack').room.max_players, 12);
  // 看過的題目全部排除，一開局就沒題目
  emit(a, 'set-theme', { themePreference: 5 });
  await b.wait('cs:theme-changed');
  a.clear();
  emit(a, 'start', { seenWordIds: [1, 2, 3, 4, 5, 6, 50] });
  await b.wait('cs:pool-exhausted');
  emit(b, 'pool-decision', { repeat: true });
  await sleep(50);
  assert.equal(b.of('cs:timer').length, 0, '不是房主不能決定');
  emit(a, 'pool-decision', { repeat: true });
  await b.wait('cs:timer');
  assert.equal(a.last('cs:word-used').id, 50, '用房主選的主題出題');

  emit(a, 'reset-lobby');
  await b.wait('cs:lobby-reset');
  b.clear();
  emit(a, 'set-theme', { themePreference: -9 });
  emit(a, 'set-theme', { themePreference: 0 });
  assert.equal((await b.wait('cs:theme-changed')).themePreference, 0);
  await start('start', { seenWordIds: [] });
  assert.ok(a.last('cs:word-used').id <= 6);

  emit(a, 'reset-lobby');
  a.clear(); b.clear();
  emit(a, 'start', { seenWordIds: [1, 2, 3, 4, 5, 6, 50] });
  await b.wait('cs:pool-exhausted');
  emit(a, 'pool-decision', { repeat: false });
  assert.equal((await b.wait('cs:error')).code, 'NO_WORD_LEFT');
  await b.wait('cs:finished');
});

test('猜題者打字：即時轉給提示者，重連補發；其他人的和提示階段的忽略', async () => {
  const { ps, emit, start, hintAll } = await makeRoom('CS0009', ['a9', 'b9', 'c9']);
  const { guesser, providers } = await start();
  emit(guesser, 'guess-typing', { text: '太早' });
  await hintAll(providers);
  emit(providers[0], 'guess-typing', { text: '假的' });
  emit(guesser, 'guess-typing', { text: '月' });
  emit(guesser, 'guess-typing', { text: '字'.repeat(50) });
  await providers[1].wait('cs:guess-typing', d => d.text.length === 20);
  assert.deepEqual(providers[1].of('cs:guess-typing').map(d => d.text), ['月', '字'.repeat(20)]);
  assert.equal(guesser.of('cs:guess-typing').length, 0, '不回送給猜題者');

  providers[0].socket.close();
  const back = await server.join('CS0009', providers[0].name);
  assert.equal((await back.wait('cs:guess-typing')).text.length, 20);
  const events = back.log.map(x => x.ev);
  assert.ok(events.indexOf('cs:guess-typing') > events.indexOf('cs:round1-result'));
  assert.equal(ps.length, 3);
});

// 縮短時間跑一段，結束後還原
async function withConfig(patch, run) {
  const saved = { ...config };
  Object.assign(config, patch);
  try { await run(); } finally { Object.assign(config, saved); }
}

test('倒數歸零：沒出牌也會進作答，沒作答就代交空白，兩輪都沒猜就揭曉', () =>
  withConfig({ timerMs: 60, guessGraceMs: 20, round2DelayMs: 20 }, async () => {
    const { ps, emit } = await makeRoom('CS0007', ['a7', 'b7']);
    emit(ps[0], 'start');
    const last = await ps[1].wait('cs:guess-result', d => d.wasRound2);
    assert.equal(last.correct, false);
    assert.equal(last.answer, '');
    assert.ok(last.word);
    const flow = ps[1].log.map(x => x.ev).filter(ev => /round|guess-result/.test(ev));
    assert.deepEqual(flow, ['cs:round1-start', 'cs:round1-result', 'cs:guess-result', 'cs:round2-start', 'cs:round2-result', 'cs:guess-result']);
  }));

test('猜題者斷線太久：跳過本題；時間內回來就繼續', () =>
  withConfig({ guesserOfflineMs: 150 }, async () => {
    const { start } = await makeRoom('CS0008', ['a8', 'b8', 'c8']);
    const { guesser, providers } = await start();
    guesser.socket.close();
    await providers[0].wait('room:player-offline');
    const back = await server.join('CS0008', guesser.name);
    await sleep(250);
    assert.equal(providers[0].of('cs:guess-result').length, 0);

    back.socket.close();
    assert.equal((await providers[0].wait('cs:guess-result')).skipped, true);
  }));
