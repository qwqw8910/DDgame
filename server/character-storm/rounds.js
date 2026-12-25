'use strict';

// 默契字囊團 — 一題之內的兩輪：提示 → 作答 →（猜錯）第二輪 → 揭曉

const { processHints } = require('./filterLogic');
const spyLogic = require('./spy');
const S = require('./state');
const { remainingMs, clearTimer, startTimer } = require('./timer');
const { ROUND2_QUOTA, config } = require('./config');

function createRounds(roster) {
  const { touch, room, onlineProviders, eachSocket, playerList, emitRole } = roster;

  function beginHints(roomId, game, isRound2) {
    eachSocket(S.providersOf(game), sock => sock.emit('cs:word-revealed', S.wordPayload(game)));
    startTimer(room(roomId), game, () => endHints(roomId, game, isRound2));
  }

  function beginRound2(roomId, game) {
    game.round2Hints   = {};
    game.round2Pending = false;
    game.roundPhase    = 'round2';
    for (const p of S.providersOf(game)) p.quota = ROUND2_QUOTA;
    room(roomId).emit('cs:round2-start', { players: playerList(roomId, game) });
    eachSocket(game.players, emitRole);
    beginHints(roomId, game, true);
    touch(roomId);
  }

  // 第一輪猜錯：停一下再進第二輪
  function round2Soon(roomId, game) {
    game.round2Pending = true;
    setTimeout(() => { if (game.round2Pending) beginRound2(roomId, game); }, config.round2DelayMs);
  }

  // ── 提示結束：處理撞字 → 發結果 → 開始作答倒數 ───────────────
  function endHints(roomId, game, isRound2) {
    clearTimer(game);
    const hintRecord = isRound2 ? game.round2Hints : game.round1Hints;
    const hints = S.providersOf(game)
      .filter(p => hintRecord[p.id])
      .map(p => ({ id: p.id, text: hintRecord[p.id] }));
    const { forProvider, forGuesser, symbolMap } = processHints(hints, isRound2 ? game.symbolMap : {});

    // 間諜遮擋只作用在第一輪；被指定者沒出牌則技能作廢
    if (!isRound2 && game.spy.used) game.spy.mask = spyLogic.rollSpyMask(hints, game.spy.targetId);
    const spyMask = isRound2 ? null : game.spy.mask;

    game.symbolMap  = symbolMap;
    game.roundPhase = isRound2 ? 'round2-result' : 'round1-result';

    // 快取原始資料；提示者視角依觀看者客製，所以發送／重連時才組 payload
    const cache = {
      hints: spyLogic.maskGuesserHints(forGuesser, spyMask), hintsProvider: forProvider, symbolMap, isRound2,
      wordLength: [...(game.currentWord?.word ?? '')].length,
      spyMask: spyLogic.publicMask(spyMask),
      _rawMask: spyMask,
    };
    game[isRound2 ? 'cachedRound2Result' : 'cachedRound1Result'] = cache;
    eachSocket(game.players, (sock, player) => sock.emit(`cs:${game.roundPhase}`, S.buildResultPayload(cache, player)));

    awaitGuess(roomId, game);
    touch(roomId);
  }

  // 作答倒數；猜題者斷線或卡住時代交空白，避免全房卡死
  function awaitGuess(roomId, game, ms) {
    const phase = game.roundPhase;
    startTimer(room(roomId), game, () => {
      if (game.roundPhase === phase) resolveGuess(roomId, game, '');
    }, config.guessGraceMs, ms);
  }

  // 在線的提示者都出牌了就提早結束倒數（離線的人不等）
  function endHintsIfDone(roomId, game) {
    const hintRecord = S.hintRecordOf(game);
    if (onlineProviders(roomId, game).every(p => hintRecord[p.id])) {
      endHints(roomId, game, game.roundPhase === 'round2');
    }
  }

  // ── 結算一次猜題（猜題者送出，或逾時代交空白）─────────────────
  function resolveGuess(roomId, game, answer) {
    // 只有作答階段才接受答案，避免提示階段提早猜或重複結算
    if (!S.ANSWER_PHASES.includes(game.roundPhase)) return;
    const isRound2 = game.roundPhase === 'round2-result';
    const trimmed  = (answer ?? '').trim();
    const { correct, a, b } = S.judge(game, trimmed);

    game.roundPhase = 'revealing';
    clearTimer(game);

    const showWord = correct || isRound2;
    room(roomId).emit('cs:guess-result', {
      correct, answer: trimmed,
      word:      showWord ? game.currentWord?.word  : null,
      author:    showWord ? game.currentWord?.author : null,
      wasRound2: isRound2, a, b,
      // 題目揭曉時一併揭曉被間諜遮住的字（不含間諜身分）
      spyReveal: showWord ? (game.spy.mask ?? null) : null,
      // 揭曉時公布撞字：哪些字被代換成符號、誰用過
      collisions: showWord ? S.collectCollisions(game) : null,
    });
    if (!showWord) round2Soon(roomId, game);
    touch(roomId);
  }

  // 猜題者離開／長時間斷線 → 本題作廢，交給房主按「下一位」
  function abortTurn(roomId, game) {
    clearTimer(game);
    game.guesserLeft   = true;
    game.round2Pending = false;
    game.roundPhase    = 'revealing';
    room(roomId).emit('cs:guess-result', {
      correct: false, answer: '', word: game.currentWord?.word ?? null,
      author: game.currentWord?.author ?? null, wasRound2: true, a: 0, b: 0,
      skipped: true,
    });
    touch(roomId);
  }

  // 伺服器重啟後接回：重排目前階段的倒數。題目與提示由重連時的 resend 補發（hooks.js）
  function resume(roomId, game, minMs) {
    const phase = game.roundPhase;
    const ms = Math.max(remainingMs(game), minMs);
    if (S.HINT_PHASES.includes(phase)) startTimer(room(roomId), game, () => endHints(roomId, game, phase === 'round2'), 0, ms);
    else if (S.ANSWER_PHASES.includes(phase)) awaitGuess(roomId, game, ms);
    else if (game.round2Pending) round2Soon(roomId, game);
  }

  return { beginHints, endHintsIfDone, resolveGuess, abortTurn, resume };
}

module.exports = { createRounds };
