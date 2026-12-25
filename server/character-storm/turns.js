'use strict';

// 默契字囊團 — 開局、換下一位猜題者、抽題、結束

const { assignRoles } = require('./roleAssign');
const spyLogic = require('./spy');
const S = require('./state');
const { clearTimer } = require('./timer');
const { THEME_RANDOM } = require('./config');

function createTurns(roster, rounds, store) {
  const { room, isOnline, onlineProviders, eachSocket, playerList, emitRole, emitSpyRole } = roster;
  let availableThemes = [0, 1, 2, 3]; // 啟動時由 DB 覆寫，題庫管理異動後刷新

  // ── 開局 / 換人 / 結束 ────────────────────────────────────────
  function startGame(roomId, game) {
    const online = game.players.map((_, i) => i).filter(i => isOnline(roomId, game.players[i].id));
    game.status              = 'playing';
    game.currentGuesserIndex = online.length ? online[Math.floor(Math.random() * online.length)] : 0;
    game.themeId = game.themePreference === THEME_RANDOM
      ? availableThemes[Math.floor(Math.random() * availableThemes.length)]
      : game.themePreference;
    game.roundNumber    = 1;
    game.guesserHistory = [];
    return beginTurn(roomId, game);
  }

  async function nextTurn(roomId, game) {
    const prevGuesser = game.guesserLeft ? null : S.getCurrentGuesser(game);
    game.guesserLeft = false;
    if (prevGuesser) game.guesserHistory.push(prevGuesser.id);

    const nextIndex = findNextGuesserIndex(roomId, game);
    if (nextIndex === -1) return finish(roomId, game);
    game.currentGuesserIndex = nextIndex;
    game.roundNumber        += 1;
    await beginTurn(roomId, game);
  }

  // 下一位在線、還沒猜過的人；沒有就回 -1
  function findNextGuesserIndex(roomId, game) {
    const total = game.players.length;
    for (let i = 1; i <= total; i++) {
      const idx    = (game.currentGuesserIndex + i) % total;
      const player = game.players[idx];
      if (!player || !isOnline(roomId, player.id)) continue;
      if (!game.guesserHistory.includes(player.id)) return idx;
    }
    return -1;
  }

  function finish(roomId, game) {
    clearTimer(game);
    game.status = 'finished'; game.roundPhase = null; game.round2Pending = false;
    room(roomId).emit('cs:finished', { players: playerList(roomId, game) });
  }

  function finishForNoWord(roomId, game, message) {
    room(roomId).emit('cs:error', { code: 'NO_WORD_LEFT', message });
    finish(roomId, game);
  }

  // ── 新的一題（新猜題者）──────────────────────────────────────
  async function beginTurn(roomId, game) {
    game.round1Hints = {};
    game.round2Hints = {};
    game.symbolMap   = {};
    game.roundPhase  = 'round1';
    game.round2Pending = false;

    const assignments = assignRoles(game.players, game.currentGuesserIndex);
    for (const { id, role, quota } of assignments) {
      const p = S.findPlayer(game, id);
      if (p) { p.role = role; p.quota = quota; }
    }
    // 持久化角色分配
    for (const { id, role, quota } of assignments) {
      await store.upsertSessionRole(roomId, id, role, quota).catch(() => {});
    }

    room(roomId).emit('cs:round1-start', {
      roundNumber:         game.roundNumber,
      currentGuesserIndex: game.currentGuesserIndex,
      players:             playerList(roomId, game),
    });

    // 間諜：人數達門檻時，從在線提示者中隨機指派（每個猜題回合重抽）
    const providerIds   = onlineProviders(roomId, game).map(p => p.id);
    const spyCandidates = game.spyEnabled && spyLogic.canHaveSpy(providerIds.length) ? providerIds : [];
    game.spy = spyLogic.createSpyState(spyLogic.pickSpyId(spyCandidates));

    eachSocket(game.players, (sock, player) => {
      emitRole(sock, player);
      emitSpyRole(sock, game, player.id);
    });
    await beginWordPhase(roomId, game);
  }

  // 不同主題可能有同一個詞（「全部主題」模式），抽到本局用過的詞就排除該筆重抽
  async function drawUnused(game) {
    const draw = () => store.drawWord(game.usedWordIds, game.themeId ?? 0).catch(() => null);
    let w = await draw();
    for (let retry = 0; w && game.usedWords.includes(w.word) && retry < 20; retry++) {
      game.usedWordIds.push(w.id);
      w = await draw();
    }
    return w;
  }

  // 抽題並開始提示倒數。題庫抽完時不自動重複出題，改問房主（cs:pool-decision）
  async function beginWordPhase(roomId, game) {
    const word = await drawUnused(game);
    if (!word) {
      if (!game.usedWordIds.length) return finishForNoWord(roomId, game, '題庫沒有可用的題目，無法開始。');
      clearTimer(game);
      game.roundPhase = 'pool-exhausted';
      room(roomId).emit('cs:pool-exhausted', {});
      return;
    }

    game.currentWord = word;
    game.usedWordIds.push(word.id);
    game.usedWords.push(word.word);
    // 只送題目 id（不含內容，猜題者不會因此得知答案），讓各端 localStorage 記錄
    room(roomId).emit('cs:word-used', { id: word.id });
    rounds.beginHints(roomId, game, false);
  }

  function repeatWords(roomId, game) {
    game.usedWordIds = [];
    game.usedWords   = [];
    return beginWordPhase(roomId, game);
  }

  return {
    setThemes: (ids) => { availableThemes = ids; }, getThemes: () => availableThemes,
    startGame, nextTurn, finish, finishForNoWord, repeatWords,
  };
}

module.exports = { createTurns };
