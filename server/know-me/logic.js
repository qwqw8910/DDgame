'use strict';

// 懂我再說 — 純函式：遊戲狀態、回合資料整理（不碰 socket / DB）

const SWAP_LIMIT = 3; // 每回合最多換幾次題目

// 房間與玩家由房間模組管理，這裡只存回合進度
const newGame = () => ({
  currentRound:    null,
  currentQuestion: null,
  guesses:         [],
  topics:          null,
  round_pool:      [],   // 還沒輪到當被猜者的玩家 id
  _previewUsedIds: [],
  _previewTopicId: null,
  _revealing:      false,
});

const shuffled = list => [...list].sort(() => Math.random() - 0.5);

/** 計算本回合有資格猜測的玩家（非被猜者、回合開始前已在房間） */
function getEligibleGuessers(players, round) {
  if (!round) return [];
  const roundStart = round.created_at ? new Date(round.created_at).getTime() : null;
  return players.filter(p => {
    if (p.id === round.subject_player_id) return false;
    if (!roundStart || !p.created_at) return true;
    return new Date(p.created_at).getTime() <= roundStart;
  });
}

const submittedCount = game => new Set(game.guesses.map(g => g.player_id)).size;

/** 建構要廣播的回合物件，揭曉前遮蔽 subject_answer */
function buildRoundPayload(round, forReveal = false) {
  if (!round) return null;
  return { ...round, subject_answer: forReveal ? round.subject_answer : null };
}

/** 注入 topic_name 到 round 物件 */
function enrichRoundWithTopic(round, topics) {
  if (!round || !round.topic_id) return round;
  const topic = (topics ?? []).find(t => t.id === round.topic_id);
  return topic ? { ...round, topic_name: topic.name } : round;
}

const buildQuestion = q => ({ id: q.id, a: q.option_a, b: q.option_b, title: q.title || null, author: q.author || null });

// 只給被猜者看的預覽題目
const buildPreview = (q, swapCount) => ({ question: buildQuestion(q), swapCount, swapLimit: SWAP_LIMIT });

/** 提供給 room:join-ack 的遊戲狀態 */
function buildGameState(game) {
  const round = game.currentRound;
  const isRevealing = round?.status === 'revealing';
  return {
    currentRound:    buildRoundPayload(round, isRevealing),
    topics:          game.topics || [],
    currentQuestion: round?.status === 'previewing_question' ? null : (game.currentQuestion ?? null),
    guesses: isRevealing
      ? game.guesses
      : game.guesses.map(({ id, round_id, player_id, guess }) => ({ id, round_id, player_id, guess })),
  };
}

module.exports = {
  SWAP_LIMIT, newGame, shuffled, getEligibleGuessers, submittedCount,
  buildRoundPayload, enrichRoundWithTopic, buildQuestion, buildPreview, buildGameState,
};
