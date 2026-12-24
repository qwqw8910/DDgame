// ================================================================
//  懂我再說 — 整合測試（真 socket.io + 記憶體假 DB）
//  執行（在 server/ 下）：node --test --test-force-exit tests/integration/know-me.test.js
// ================================================================
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { makeTableDb } = require('../helpers/tableDb');
const { startServer, sleep } = require('../helpers/socketRoom');
const { registerNamespace } = require('../../know-me/index');

let server, db;

before(async () => {
  db = makeTableDb({
    topics: [{ id: 1, name: '日常' }, { id: 2, name: '只有一題' }],
    questions: [
      ...Array.from({ length: 12 }, (_, i) => ({ id: 101 + i, topic_id: 1, option_a: `甲${i}`, option_b: `乙${i}`, title: null, author: null })),
      { id: 201, topic_id: 2, option_a: '早', option_b: '晚', title: '作息', author: '小明' },
    ],
  });
  server = await startServer({ path: '/', appId: 'know-me', register: io => registerNamespace(io, db) });
});
after(() => server.close());

async function makeRoom(roomId, names, opts) {
  const host = await server.create(roomId, names[0], opts);
  const ps = [host];
  for (const n of names.slice(1)) ps.push(await server.join(roomId, n));
  return ps;
}

// 開局並回傳 { subject, others, round }
async function start(ps) {
  ps.forEach(p => p.clear());
  ps[0].send('start_game');
  await Promise.all(ps.map(p => p.wait('game_started')));
  return cast(ps, ps[0].last('game_started').currentRound);
}
const cast = (ps, round) => ({
  round,
  subject: ps.find(p => p.id === round.subject_player_id),
  others: ps.filter(p => p.id !== round.subject_player_id),
});
const reachedStatus = (ps, status) => Promise.all(ps.map(p => p.wait('round_updated', d => d.currentRound.status === status)));

// 選主題 → 確認題目 → 作答，停在猜測階段
async function toGuessing(ps, subject, answer = 'A') {
  subject.send('select_topic', { topicId: 1 });
  await subject.wait('preview_question');
  subject.send('confirm_question');
  await reachedStatus(ps, 'selecting_answer');
  subject.send('submit_answer', { answer });
  await reachedStatus(ps, 'guessing');
}

test('完整一局：選主題 → 換題 → 作答 → 猜測 → 揭曉計分 → 下一回合 → 結束 → 重新開始', async () => {
  const ps = await makeRoom('KM0001', ['a', 'b', 'c']);
  const [a, b] = ps;

  b.send('start_game');
  assert.equal((await b.wait('error')).message, '只有房主可以開始遊戲');

  const { subject, others, round } = await start(ps);
  assert.equal(round.status, 'selecting_topic');
  assert.deepEqual(a.last('game_started').topics.map(t => t.name), ['日常', '只有一題']);
  assert.equal(a.last('game_started').room.status, 'playing');

  others[0].clear();
  others[0].send('select_topic', { topicId: 1 });
  assert.equal((await others[0].wait('error')).message, '只有被猜者可以選主題');

  // 題目先只給被猜者預覽
  subject.send('select_topic', { topicId: 1 });
  const preview = await subject.wait('preview_question');
  assert.equal(preview.swapCount, 0);
  assert.equal(preview.swapLimit, 3);
  await reachedStatus(ps, 'previewing_question');
  assert.equal(others[0].last('round_updated').currentQuestion, null);
  assert.equal(others[0].last('round_updated').currentRound.topic_name, '日常');

  const seen = new Set([preview.question.id]);
  for (let i = 1; i <= 3; i++) {
    subject.send('swap_question');
    seen.add((await subject.wait('preview_question', d => d.swapCount === i)).question.id);
  }
  assert.equal(seen.size, 4, '換題不會抽到看過的題目');
  subject.send('swap_question');
  assert.equal((await subject.wait('error')).message, '換題次數已用完');
  assert.equal(others[0].of('preview_question').length, 0, '其他人看不到預覽');

  subject.send('confirm_question');
  await reachedStatus(ps, 'selecting_answer');
  assert.equal(others[0].last('round_updated').currentQuestion.id, subject.last('preview_question').question.id);

  subject.send('submit_answer', { answer: 'A' });
  await reachedStatus(ps, 'guessing');
  assert.equal(others[0].last('round_updated').currentRound.subject_answer, null, '揭曉前不公布答案');
  assert.equal(others[0].last('round_updated').currentQuestion, undefined, '沒帶題目＝沿用目前的');
  assert.equal((await subject.wait('answer_accepted')).answer, 'A');
  assert.equal(others[0].of('answer_accepted').length, 0);

  subject.clear();
  subject.send('submit_guess', { guess: 'A' });
  assert.equal((await subject.wait('error')).message, '被猜者不能猜測');

  others[0].send('submit_guess', { guess: 'A' });
  await a.wait('guess_progress', d => d.submitted === 1 && d.total === 2);
  others[1].send('submit_guess', { guess: 'B' });
  const reveal = await a.wait('round_revealed');
  assert.equal(reveal.currentRound.subject_answer, 'A');
  assert.equal(reveal.guesses.find(g => g.player_id === others[0].id).is_correct, true);
  assert.equal(reveal.guesses.find(g => g.player_id === others[1].id).is_correct, false);
  const scoreOf = (list, p) => list.find(x => x.id === p.id).score;
  assert.equal(scoreOf(reveal.players, others[0]), 1);
  assert.equal(scoreOf(reveal.players, others[1]), 0);
  assert.equal(scoreOf(reveal.players, subject), 0, '有人猜中有人猜錯：被猜者不加不減');

  ps.forEach(p => p.clear());
  b.send('next_round');
  assert.equal((await b.wait('error')).message, '只有房主可以進行下一回合');
  a.send('next_round');
  const next = await b.wait('round_updated');
  assert.equal(next.currentRound.round_number, 2);
  assert.notEqual(next.currentRound.subject_player_id, subject.id);
  assert.equal(next.currentQuestion, null);

  // 全員猜中：被猜者 +1
  const second = cast(ps, next.currentRound);
  await toGuessing(ps, second.subject, 'B');
  second.others.forEach(p => p.send('submit_guess', { guess: 'B' }));
  const reveal2 = await a.wait('round_revealed');
  const before = scoreOf(reveal.players, second.subject);
  assert.equal(scoreOf(reveal2.players, second.subject), before + 1);

  a.send('end_game');
  const finished = await b.wait('game_finished');
  assert.equal(finished.room.status, 'finished');
  assert.equal(scoreOf(finished.players, second.subject), before + 1);

  a.send('restart_game');
  const restarted = await b.wait('game_restarted');
  assert.equal(restarted.room.status, 'waiting');
  assert.ok(restarted.players.every(p => p.score === 0 && p.is_ready === false));
});

test('人數不足、主題用完會收到說明', async () => {
  const [a] = await makeRoom('KM0002', ['a2']);
  a.send('start_game');
  assert.equal((await a.wait('error')).message, '至少需要 2 位玩家才能開始！');

  const b = await server.join('KM0002', 'b2');
  const { subject } = await start([a, b]);
  subject.send('select_topic', { topicId: 2 });
  assert.equal((await subject.wait('preview_question')).question.title, '作息');
  subject.send('swap_question');
  assert.equal((await subject.wait('error')).message, '此主題已無更多題目可換');
});

test('斷線重連：被猜者拿回預覽題目；猜測中重連看不到答案與對錯', async () => {
  const ps = await makeRoom('KM0003', ['a3', 'b3', 'c3']);
  const { subject, others } = await start(ps);
  subject.send('select_topic', { topicId: 1 });
  const { question } = await subject.wait('preview_question');

  // 切換網路：新連線先接上，舊連線才斷（舊的先斷會被當成離場，直接換下一位被猜者）
  const back = await server.join('KM0003', subject.name);
  subject.socket.close();
  assert.equal(back.last('room:join-ack').type, 'reconnect');
  assert.equal((await back.wait('preview_question')).question.id, question.id);
  assert.equal(back.last('room:join-ack').gameState.currentQuestion, null, '預覽中不從 join-ack 給題目');
  assert.equal(back.last('room:join-ack').gameState.topics.length, 2);

  const room = [back, ...others];
  room.forEach(p => p.clear());
  back.send('confirm_question');
  await reachedStatus(room, 'selecting_answer');
  back.send('submit_answer', { answer: 'B' });
  await reachedStatus(room, 'guessing');
  others[0].send('submit_guess', { guess: 'B' });
  await others[0].wait('guess_progress');

  others[0].socket.close();
  const guesser = await server.join('KM0003', others[0].name);
  const gs = guesser.last('room:join-ack').gameState;
  assert.equal(gs.currentRound.status, 'guessing');
  assert.equal(gs.currentRound.subject_answer, null);
  assert.equal(gs.currentQuestion.id, question.id);
  assert.deepEqual(gs.guesses.map(g => [g.player_id, g.guess, 'is_correct' in g]), [[guesser.id, 'B', false]]);
});

test('猜測中有人斷線：剩下在線的人都猜完就揭曉', async () => {
  const ps = await makeRoom('KM0004', ['a4', 'b4', 'c4']);
  const { subject, others } = await start(ps);
  await toGuessing(ps, subject);
  others[0].send('submit_guess', { guess: 'A' });
  await subject.wait('guess_progress');
  others[1].socket.close();
  assert.equal((await subject.wait('round_revealed')).guesses.length, 1);
});

test('被猜者離開會換下一位；房主離開後由下一位房主接手', async () => {
  const ps = await makeRoom('KM0005', ['a5', 'b5', 'c5']);
  const { subject, others } = await start(ps);
  subject.send('room:leave');
  const next = (await others[0].wait('round_updated')).currentRound;
  assert.equal(next.round_number, 2);
  assert.ok(others.some(p => p.id === next.subject_player_id));

  const hostId = subject === ps[0] ? (await others[0].wait('room:host-changed')).newHostId : ps[0].id;
  const host = others.find(p => p.id === hostId);
  const other = others.find(p => p !== host);
  host.clear(); other.clear();
  host.send('room:leave');
  assert.equal((await other.wait('room:host-changed')).newHostId, other.id);
  other.send('end_game');
  assert.equal((await other.wait('game_finished')).room.status, 'finished');
});

test('被猜者在選主題時斷線：直接換下一位', async () => {
  const ps = await makeRoom('KM0008', ['a8', 'b8', 'c8']);
  const { subject, others } = await start(ps);
  subject.socket.close();
  const next = (await others[0].wait('round_updated')).currentRound;
  assert.equal(next.round_number, 2);
  assert.notEqual(next.subject_player_id, subject.id);
});

test('沒有觀戰者：進行中可以直接加入，但不列入這一回合的猜測人數；滿房會被拒絕', async () => {
  const ps = await makeRoom('KM0006', ['a6', 'b6'], { maxPlayers: 3 });
  const { subject, others } = await start(ps);
  await sleep(5);
  const late = await server.join('KM0006', 'late');
  assert.equal(late.last('room:join-ack').type, 'player');
  assert.equal(late.last('room:join-ack').gameState.currentRound.status, 'selecting_topic');
  const full = await server.join('KM0006', 'full');
  assert.equal(full.last('room:error').code, 'ROOM_FULL');

  await toGuessing([...ps, late], subject);
  others[0].send('submit_guess', { guess: 'A' });
  assert.equal((await late.wait('guess_progress')).total, 1);
  await late.wait('round_revealed');
});

test('表情反應廣播給全房，不合法的忽略；房主可以手動揭曉', async () => {
  const ps = await makeRoom('KM0007', ['a7', 'b7', 'c7']);
  const [a, b] = ps;
  b.send('send_reaction', { emoji: '💩' });
  b.send('send_reaction', { emoji: '🎉' });
  assert.deepEqual(await a.wait('reaction_broadcast'), { emoji: '🎉', nickname: 'b7' });

  const { subject, others } = await start(ps);
  await toGuessing(ps, subject);
  others[0].send('submit_guess', { guess: 'A' });
  await a.wait('guess_progress');
  b.send('reveal_round');
  await sleep(100);
  assert.equal(b.of('round_revealed').length, 0, '不是房主不能揭曉');
  a.send('reveal_round');
  await b.wait('round_revealed');
});
