'use strict';

// ================================================================
//  懂我再說 — 預設 namespace（'/'），事件名稱沒有前綴
//
//  房間管理委託 server/room，錯誤回報與封存清理由 lib/gameNamespace 處理。
//  本檔只負責：事件 → 檢查身分與階段 → 廣播；流程在 rounds.js、資料存取在 store.js。
//  回合、題目、猜測寫入 Supabase（rounds / guesses / questions）。
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const { GameError } = require('../lib/gameError');
const L = require('./logic');
const { createStore } = require('./store');
const { createRounds } = require('./rounds');

const MIN_PLAYERS = 2;
const REACTIONS = ['🎉', '😱', '😅', '🔥'];
// 還沒作答就離場 → 這一回合進行不下去
const SUBJECT_PHASES = ['selecting_topic', 'previewing_question', 'selecting_answer'];

function registerNamespace(io, db) {
  const store = createStore(db);
  const kit = createGameNamespace(io, db, {
    path: '/', appId: 'know-me', prefix: '', tag: 'KnowMe', // appId 對齊 DB rooms.app_id 預設值
    GameError, newGame: L.newGame,
    roomIdOptional: true, // 這款的 client 原本就不帶 roomId
    snapshot: { version: 1, resume: (roomId, game) => rounds.resume(roomId, game) },
  });
  const { ns } = kit;
  const rounds = createRounds(kit, store);

  const broadcastRound = (roomId, game, extra) =>
    ns.to(roomId).emit('round_updated', { currentRound: L.buildRoundPayload(game.currentRound), ...extra });

  // 被猜者專用動作的檢查：身分與階段不符就回說明
  function requireSubject(game, playerId, status, notSubject, wrongPhase) {
    const round = game.currentRound;
    if (!round || round.subject_player_id !== playerId) throw new GameError('FORBIDDEN', notSubject);
    if (round.status !== status) throw new GameError('BAD_PHASE', wrongPhase);
    return round;
  }
  // 預覽題目時的動作（換題、確認）：不符合就忽略
  const isPreviewing = (game, playerId) =>
    game.currentRound?.subject_player_id === playerId && game.currentRound.status === 'previewing_question';

  kit.register({
    hooks: {
      minPlayers: MIN_PLAYERS,
      canJoinAsPlayer: () => true, // 遊戲進行中也能隨時加入

      buildGameState(roomId) {
        const game = kit.getGame(roomId);
        return game && L.buildGameState(game);
      },

      async onPlayerJoined(socket, roomId, playerId, isReconnect) {
        const game = kit.ensureGame(roomId);
        if (!isReconnect) return;
        if (!game.topics) game.topics = await store.getTopics();
        // 被猜者在預覽題目時重連 → 重傳預覽
        if (!isPreviewing(game, playerId)) return;
        const round = game.currentRound;
        const q = game.currentQuestion ?? (round.question_id ? await store.getQuestionById(round.question_id) : null);
        if (q) socket.emit('preview_question', L.buildPreview(q, round.swap_count ?? 0));
      },

      // 玩家離開（踢出 / 斷線 / 主動）
      async onPlayerLeft(roomId, playerId) {
        const game = kit.getGame(roomId);
        const round = game?.currentRound;
        if (!round) return;
        if (round.subject_player_id === playerId && SUBJECT_PHASES.includes(round.status)) {
          await rounds.skipSubject(roomId, game, playerId).catch(err => console.error('[KnowMe] 跳關', err.message));
        } else if (round.status === 'guessing') {
          // 重新計算是否全員已提交（只算在線玩家）
          const waiting = L.getEligibleGuessers(kit.roomPlayers(roomId), round).filter(p => p.is_online);
          if (waiting.length > 0 && L.submittedCount(game) >= waiting.length) rounds.revealSoon(roomId, game);
        }
      },
    },

    actions: {
      // ── 房主 ────────────────────────────────────────────────
      start_game: { host: '只有房主可以開始遊戲', run({ roomId, game }) {
        if (kit.roomPlayers(roomId).length < MIN_PLAYERS) throw new GameError('NOT_ENOUGH', `至少需要 ${MIN_PLAYERS} 位玩家才能開始！`);
        return rounds.startGame(roomId, game);
      } },
      next_round:   { host: '只有房主可以進行下一回合', run: ({ roomId, game }) => rounds.nextRound(roomId, game) },
      end_game:     { host: '只有房主可以結束遊戲', run: ({ roomId, game }) => rounds.endGame(roomId, game) },
      restart_game: { host: '只有房主可以重新開始', run: ({ roomId, game }) => rounds.restartGame(roomId, game) },
      // 手動揭曉（以防自動揭曉未觸發）
      reveal_round({ roomId, playerId, game, socket }) {
        if (kit.isHost(roomId, playerId)) return rounds.reveal(roomId, game, socket);
      },

      // ── 被猜者 ──────────────────────────────────────────────
      async select_topic({ roomId, playerId, game, socket }, { topicId }) {
        if (!topicId) return;
        const round = requireSubject(game, playerId, 'selecting_topic', '只有被猜者可以選主題', '目前不是選主題階段');
        const usedIds = await store.getUsedQuestionIds(roomId);
        const q = await store.getRandomQuestion(topicId, usedIds);
        if (!q) throw new GameError('NO_QUESTION', '此主題題目已全部用完，請選其他主題！');

        const updated = await store.updateRound(round.id, { question_id: q.id, topic_id: topicId, status: 'previewing_question' });
        game.currentRound    = L.enrichRoundWithTopic({ ...updated, swap_count: 0 }, game.topics);
        game.currentQuestion = q;
        game._previewUsedIds = [...usedIds, q.id];
        game._previewTopicId = topicId;
        broadcastRound(roomId, game, { currentQuestion: null });
        socket.emit('preview_question', L.buildPreview(q, 0));
      },

      async swap_question({ playerId, game, socket }) {
        if (!isPreviewing(game, playerId)) return;
        const round = game.currentRound;
        const swapCount = (round.swap_count ?? 0) + 1;
        if (swapCount > L.SWAP_LIMIT) throw new GameError('SWAP_LIMIT', '換題次數已用完');
        const q = await store.getRandomQuestion(game._previewTopicId || round.topic_id, game._previewUsedIds);
        if (!q) throw new GameError('NO_QUESTION', '此主題已無更多題目可換');

        const updated = await store.updateRound(round.id, { question_id: q.id });
        game.currentRound    = L.enrichRoundWithTopic({ ...updated, swap_count: swapCount }, game.topics);
        game.currentQuestion = q;
        game._previewUsedIds = [...game._previewUsedIds, q.id];
        socket.emit('preview_question', L.buildPreview(q, swapCount));
      },

      // 確認題目後才廣播給全員
      async confirm_question({ roomId, playerId, game }) {
        if (!isPreviewing(game, playerId)) return;
        const round = game.currentRound;
        const updated = await store.updateRound(round.id, { status: 'selecting_answer' });
        game.currentRound = L.enrichRoundWithTopic({ ...updated, swap_count: round.swap_count ?? 0 }, game.topics);
        const q = game.currentQuestion || (round.question_id ? await store.getQuestionById(round.question_id) : null);
        broadcastRound(roomId, game, { currentQuestion: q ? L.buildQuestion(q) : null });
      },

      async submit_answer({ roomId, playerId, game, socket }, { answer }) {
        if (!['A', 'B'].includes(answer)) return;
        const round = requireSubject(game, playerId, 'selecting_answer', '只有被猜者可以提交答案', '目前不是選答案階段');
        const updated = await store.updateRound(round.id, { subject_answer: answer, status: 'guessing' });
        game.currentRound = L.enrichRoundWithTopic(updated, game.topics);
        game.guesses      = [];
        broadcastRound(roomId, game);
        socket.emit('answer_accepted', { answer });
      },

      // ── 其他玩家 ────────────────────────────────────────────
      async submit_guess({ roomId, playerId, game, socket }, { guess }) {
        if (!['A', 'B'].includes(guess)) return;
        const round = game.currentRound;
        if (round?.status !== 'guessing') throw new GameError('BAD_PHASE', '目前不是猜測階段');
        if (round.subject_player_id === playerId) throw new GameError('FORBIDDEN', '被猜者不能猜測');
        await store.submitGuess(round.id, playerId, guess);

        const mine = game.guesses.findIndex(g => g.player_id === playerId);
        const newGuess = { round_id: round.id, player_id: playerId, guess };
        if (mine >= 0) game.guesses[mine] = { ...game.guesses[mine], ...newGuess };
        else game.guesses.push(newGuess);

        const submitted = L.submittedCount(game);
        const total     = L.getEligibleGuessers(kit.roomPlayers(roomId), round).length;
        ns.to(roomId).emit('guess_progress', { submitted, total, submittedIds: game.guesses.map(g => g.player_id) });
        if (submitted >= total && total > 0) rounds.revealSoon(roomId, game, socket);
      },

      send_reaction({ roomId, playerId }, { emoji }) {
        if (!REACTIONS.includes(emoji)) return;
        const player = kit.roomPlayers(roomId).find(p => p.id === playerId);
        ns.to(roomId).emit('reaction_broadcast', { emoji, nickname: player?.nickname ?? '???' });
      },
    },
  });

  return { games: kit.games };
}

module.exports = { registerNamespace };
