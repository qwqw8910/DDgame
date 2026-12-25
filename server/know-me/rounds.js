'use strict';

// 懂我再說 — 回合流程：開局、換下一位被猜者、揭曉、結束、重新開始

const L = require('./logic');

const REVEAL_DELAY_MS = 800; // 最後一個人猜完後，停一下再揭曉

function createRounds(kit, store) {
  const players = roomId => kit.roomCache.getPlayers(roomId);

  // 寫房間更新時，同時持久化 DB + 同步 roomCache，避免兩處遺漏
  async function updateRoom(roomId, updates) {
    const updated = await store.updateRoom(roomId, updates);
    kit.roomCache.updateRoom(roomId, updates);
    return updated;
  }

  function setRound(game, round) {
    game.currentRound    = round;
    game.currentQuestion = null;
    game.guesses         = [];
  }

  async function startGame(roomId, game) {
    const [first, ...rest] = L.shuffled(players(roomId));
    game.round_pool = rest.map(p => p.id);
    const round = await store.createRound(roomId, 1, first.id);
    const room  = await updateRoom(roomId, { status: 'playing', current_round_id: round.id });

    // 選主題階段需要 topics 清單；join-ack 只在進房時帶，這裡確保所有玩家拿到
    if (!game.topics) game.topics = await store.getTopics();

    setRound(game, round);
    kit.ns.to(roomId).emit('game_started', {
      room, currentRound: L.buildRoundPayload(round), topics: game.topics,
    });
  }

  // 由 pool 的第一位當下一回合的被猜者
  async function beginRound(roomId, game, prevRound, pool) {
    game.round_pool = pool.slice(1);
    const round = await store.createRound(roomId, prevRound.round_number + 1, pool[0]);
    await updateRoom(roomId, { current_round_id: round.id });
    setRound(game, round);
    kit.ns.to(roomId).emit('round_updated', { currentRound: L.buildRoundPayload(round), currentQuestion: null });
  }

  async function nextRound(roomId, game) {
    const round = game.currentRound;
    await store.updateRound(round.id, { status: 'finished' });
    let pool = game.round_pool;
    if (!pool.length) {
      const ids = players(roomId).map(p => p.id);
      pool = L.shuffled(ids.filter(id => id !== round.subject_player_id));
      if (!pool.length) pool = L.shuffled(ids);
    }
    await beginRound(roomId, game, round, pool);
  }

  // 被猜者離場 → 自動跳下一回合
  async function skipSubject(roomId, game, playerId) {
    const round = game.currentRound;
    await store.updateRound(round.id, { status: 'finished' });
    let pool = game.round_pool.filter(id => id !== playerId);
    if (!pool.length) pool = L.shuffled(players(roomId).map(p => p.id).filter(id => id !== playerId));
    if (pool.length) await beginRound(roomId, game, round, pool);
  }

  // triggerSocket：揭曉失敗時要通知的人（自動揭曉時可能沒有）
  async function reveal(roomId, game, triggerSocket = null) {
    const round = game.currentRound;
    if (!round || round.status !== 'guessing' || game._revealing) return;
    game._revealing = true;
    try {
      const guesses  = await store.getGuesses(round.id);
      const eligible = L.getEligibleGuessers(players(roomId), round);
      const [marked] = await Promise.all([
        store.markGuessesCorrect(round.id, round.subject_answer, guesses),
        store.applyRoundScores(round.id, round.subject_answer, guesses, round.subject_player_id, eligible),
      ]);
      const updated = await store.updateRound(round.id, { status: 'revealing' });
      const fresh   = await store.getPlayers(roomId);

      game.currentRound = L.enrichRoundWithTopic(updated, game.topics);
      game.guesses      = marked;
      syncScores(roomId, fresh);
      kit.ns.to(roomId).emit('round_revealed', {
        currentRound: L.buildRoundPayload(game.currentRound, true), guesses: marked, players: fresh,
      });
    } catch (err) {
      if (triggerSocket) kit.fail(triggerSocket, err);
      else console.error('[KnowMe] 揭曉失敗', err);
    } finally {
      game._revealing = false;
      kit.touch(roomId);
    }
  }

  const revealSoon = (roomId, game, triggerSocket) =>
    setTimeout(() => reveal(roomId, game, triggerSocket), REVEAL_DELAY_MS);

  // 伺服器重啟後接回：全員都猜完、正要揭曉的那一刻中斷，就接著揭曉
  function resume(roomId, game) {
    game._revealing = false;
    if (game.currentRound?.status !== 'guessing') return;
    const waiting = L.getEligibleGuessers(players(roomId), game.currentRound).filter(p => p.is_online);
    if (waiting.length && L.submittedCount(game) >= waiting.length) revealSoon(roomId, game);
  }

  const syncScores = (roomId, list) =>
    list.forEach(p => kit.roomCache.updatePlayer(roomId, p.id, { score: p.score }));

  async function endGame(roomId, game) {
    if (game.currentRound) await store.updateRound(game.currentRound.id, { status: 'finished' });
    const room = await updateRoom(roomId, { status: 'finished' });
    game.currentRound = null;
    const list = await store.getPlayers(roomId);
    syncScores(roomId, list);
    kit.ns.to(roomId).emit('game_finished', { room, players: list });
  }

  async function restartGame(roomId, game) {
    const reset = { is_ready: false, score: 0 };
    const list = players(roomId);
    await Promise.all(list.map(p => store.updatePlayer(p.id, reset)));
    const room = await updateRoom(roomId, { status: 'waiting', current_round_id: null });
    list.forEach(p => kit.roomCache.updatePlayer(roomId, p.id, reset));
    setRound(game, null);
    game.round_pool = [];
    kit.ns.to(roomId).emit('game_restarted', { room, players: await store.getPlayers(roomId) });
  }

  return { startGame, nextRound, skipSubject, reveal, revealSoon, endGame, restartGame, resume };
}

module.exports = { createRounds };
