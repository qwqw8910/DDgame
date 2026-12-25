// ================================================================
//  伺服器重啟後接回同一局 — 用事件傳進度的兩款：字元風暴、懂我再說
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/restart-events.test.js
// ================================================================
'use strict';

const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { makeTableDb } = require('../helpers/tableDb');
const { restartable, expireDeadlines } = require('../helpers/restart');
const { timing } = require('../../lib/gameSnapshots');
const { config } = require('../../character-storm/config');

timing.resumeMinMs = 300; // 接回後至少留多久（正式環境 30 秒）
config.guessGraceMs = 50;
config.round2DelayMs = 100;

let server;
afterEach(() => server?.close());
const all = (ps, ev, pred) => Promise.all(ps.map(p => p.wait(ev, pred)));

// ── 字元風暴 ─────────────────────────────────────────────────
async function characterStorm() {
  const db = makeTableDb({
    character_storm_words: ['月亮', '海洋', '蘋果'].map((word, i) => (
      { id: i + 1, word, category: '測試', author: '小明', aliases: null, is_active: true, weekday_bank: 0 })),
  });
  server = await restartable({
    path: '/character-storm', appId: 'character-storm',
    register: (io) => require('../../character-storm/index').registerNamespace(io, db),
  }, db);
  const names = ['a', 'b', 'c'];
  const ps = await server.room('R1', names);
  const send = (p, ev, data) => p.send(`cs:${ev}`, { roomId: 'R1', ...data });
  send(ps[0], 'start');
  await all(ps, 'cs:timer');
  const { players } = ps[0].last('cs:round1-start');
  const guesserName = ps.find(p => p.id === players.find(x => x.role === 'guesser').id).name;
  const castOf = list => ({ guesser: list.find(p => p.name === guesserName), providers: list.filter(p => p.name !== guesserName) });
  const comeBack = async () => castOf(await server.joinAll('R1', names));
  return { db, send, ...castOf(ps), comeBack };
}

test('字元風暴：出牌到一半重啟 → 題目、已出的牌都在，猜錯後照樣進第二輪', async () => {
  const { send, guesser, providers, comeBack } = await characterStorm();
  const answer = providers[0].last('cs:word-revealed').word;
  send(providers[0], 'submit-hint', { text: '甲' });
  await guesser.wait('cs:hint-progress', d => d.submittedIds.length === 1);
  await server.restart();

  const now = await comeBack();
  assert.equal(now.guesser.last('cs:role-assigned').role, 'guesser');
  assert.equal(now.guesser.of('cs:word-revealed').length, 0, '猜題者看不到題目');
  for (const p of now.providers) assert.equal(p.last('cs:word-revealed').word, answer);
  assert.deepEqual(now.guesser.last('cs:hint-progress').submittedIds, [providers[0].id]);
  assert.ok(now.guesser.last('cs:timer').remainingMs > 60000);

  send(now.providers[1], 'submit-hint', { text: '乙' });
  await now.guesser.wait('cs:round1-result');
  send(now.guesser, 'submit-guess', { answer: '不對' });
  await now.guesser.wait('cs:round2-start');
});

test('字元風暴：猜錯後、進第二輪前重啟 → 接回後照樣進第二輪', async () => {
  const { send, guesser, providers, comeBack } = await characterStorm();
  providers.forEach((p, i) => send(p, 'submit-hint', { text: '甲乙'[i] }));
  await guesser.wait('cs:round1-result');
  send(guesser, 'submit-guess', { answer: '不對' });
  await guesser.wait('cs:guess-result');
  await server.restart();
  const now = await comeBack();
  await now.guesser.wait('cs:round2-start');
  await now.providers[0].wait('cs:word-revealed');
});

test('字元風暴：倒數在重啟期間過了 → 留一段時間後，沒出的牌與沒猜的題都自動結束', async () => {
  const { db, send, guesser, providers, comeBack } = await characterStorm();
  send(providers[0], 'submit-hint', { text: '甲' });
  await guesser.wait('cs:hint-progress', d => d.submittedIds.length === 1);
  await server.restart();
  expireDeadlines(db);
  const reopenedAt = Date.now();
  const first = await comeBack();
  await first.guesser.wait('cs:round1-result');
  assert.ok(Date.now() - reopenedAt >= timing.resumeMinMs, '不會一接回就馬上時間到');

  await server.restart();
  expireDeadlines(db);
  const second = await comeBack();
  assert.equal((await second.guesser.wait('cs:guess-result')).correct, false);
});

// ── 懂我再說 ─────────────────────────────────────────────────
async function knowMe() {
  const db = makeTableDb({
    topics: [{ id: 1, name: '日常' }],
    questions: Array.from({ length: 4 }, (_, i) => ({ id: 101 + i, topic_id: 1, option_a: `甲${i}`, option_b: `乙${i}`, title: null, author: null })),
  });
  let games;
  server = await restartable({
    path: '/', appId: 'know-me',
    register: (io) => { ({ games } = require('../../know-me/index').registerNamespace(io, db)); },
  }, db);
  const names = ['a', 'b', 'c'];
  const ps = await server.room('R1', names);
  ps[0].send('start_game');
  await all(ps, 'game_started');
  const subjectName = ps.find(p => p.id === ps[0].last('game_started').currentRound.subject_player_id).name;
  const castOf = list => ({ ps: list, subject: list.find(p => p.name === subjectName), others: list.filter(p => p.name !== subjectName) });
  const { subject, others } = castOf(ps);
  subject.send('select_topic', { topicId: 1 });
  await subject.wait('preview_question');
  subject.send('confirm_question');
  await all(ps, 'round_updated', d => d.currentRound.status === 'selecting_answer');
  subject.send('submit_answer', { answer: 'A' });
  await all(ps, 'round_updated', d => d.currentRound.status === 'guessing');
  return { ps, others, gameNow: () => games.R1, comeBack: async () => castOf(await server.joinAll('R1', names)) };
}

test('懂我再說：猜到一半重啟 → 猜過的還在，剩下的人猜完就揭曉計分', async () => {
  const { others, comeBack } = await knowMe();
  others[0].send('submit_guess', { guess: 'A' });
  await others[0].wait('guess_progress');
  await server.restart();
  const now = await comeBack();
  now.others[1].send('submit_guess', { guess: 'B' });
  const result = await now.subject.wait('round_revealed');
  assert.equal(result.guesses.length, 2);
  assert.equal(result.players.find(p => p.id === others[0].id).score > 0, true);

  // 揭曉後再重啟：分數還在，可以開下一回合
  await server.restart();
  const later = await comeBack();
  assert.deepEqual(
    later.ps[0].last('room:join-ack').players.map(p => [p.id, p.score]).sort(),
    result.players.map(p => [p.id, p.score]).sort(),
  );
  later.ps[0].send('next_round');
  await later.ps[0].wait('round_updated', d => d.currentRound.round_number === 2);
});

test('懂我再說：大家都猜完、正要揭曉時重啟 → 接回後照樣揭曉', async () => {
  const { others, gameNow, comeBack } = await knowMe();
  others.forEach(p => p.send('submit_guess', { guess: 'A' }));
  await others[0].wait('guess_progress', d => d.submitted === 2);
  const old = gameNow();
  await server.restart();
  old.currentRound = null; // 舊程序已經不在了，它排的揭曉不能算數
  const now = await comeBack();
  assert.equal((await now.subject.wait('round_revealed')).guesses.length, 2);
});
