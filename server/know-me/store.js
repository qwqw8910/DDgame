'use strict';

// 懂我再說 — 資料存取（rounds / guesses / questions / topics / rooms / players，使用 service_role）
function createStore(db) {
  return {

    async updateRoom(roomId, updates) {
      const { data, error } = await db.from('rooms')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', roomId).select().single();
      if (error) throw error;
      return data;
    },

    async getPlayers(roomId) {
      const { data, error } = await db.from('players')
        .select('*').eq('room_id', roomId).order('join_order');
      if (error) throw error;
      return data ?? [];
    },

    async updatePlayer(playerId, updates) {
      const { data, error } = await db.from('players')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', playerId).select().single();
      if (error) throw error;
      return data;
    },

    async removePlayer(playerId) {
      await db.from('guesses').delete().eq('player_id', playerId);
      const { error } = await db.from('players').delete().eq('id', playerId);
      if (error) throw error;
    },

    async createRound(roomId, roundNumber, subjectPlayerId) {
      const { data, error } = await db.from('rounds')
        .insert({ room_id: roomId, round_number: roundNumber,
                  subject_player_id: subjectPlayerId, status: 'selecting_topic' })
        .select().single();
      if (error) throw error;
      return data;
    },

    async updateRound(roundId, updates) {
      const { data, error } = await db.from('rounds')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', roundId).select().single();
      if (error) throw error;
      return data;
    },

    async getUsedQuestionIds(roomId) {
      const { data, error } = await db.from('rounds')
        .select('question_id').eq('room_id', roomId).not('question_id', 'is', null);
      if (error) throw error;
      return (data ?? []).map(r => r.question_id);
    },

    async getRandomQuestion(topicId, usedIds = []) {
      let countQ = db.from('questions').select('id', { count: 'exact', head: true }).eq('topic_id', topicId);
      if (usedIds.length) countQ = countQ.not('id', 'in', `(${usedIds.join(',')})`);
      const { count, error: cErr } = await countQ;
      if (cErr) throw cErr;
      if (!count) return null;

      const offset = Math.floor(Math.random() * count);
      let q = db.from('questions').select('*').eq('topic_id', topicId);
      if (usedIds.length) q = q.not('id', 'in', `(${usedIds.join(',')})`);
      const { data, error } = await q.range(offset, offset);
      if (error) throw error;
      return data?.[0] ?? null;
    },

    async getQuestionById(questionId) {
      const { data, error } = await db.from('questions').select('*').eq('id', questionId).maybeSingle();
      if (error) throw error;
      return data;
    },

    async getTopics() {
      const { data, error } = await db.from('topics').select('*').order('id');
      if (error) throw error;
      return data ?? [];
    },

    async submitGuess(roundId, playerId, guess) {
      const { data, error } = await db.from('guesses')
        .upsert({ round_id: roundId, player_id: playerId, guess },
                 { onConflict: 'round_id,player_id' })
        .select().single();
      if (error) throw error;
      return data;
    },

    async getGuesses(roundId) {
      const { data, error } = await db.from('guesses').select('*').eq('round_id', roundId);
      if (error) throw error;
      return data ?? [];
    },

    async markGuessesCorrect(roundId, correctAnswer, guesses) {
      if (!guesses) guesses = await this.getGuesses(roundId);
      if (!guesses.length) return guesses;

      const correctIds   = guesses.filter(g => g.guess === correctAnswer).map(g => g.id);
      const incorrectIds = guesses.filter(g => g.guess !== correctAnswer).map(g => g.id);
      const ops = [];
      if (correctIds.length)   ops.push(db.from('guesses').update({ is_correct: true  }).in('id', correctIds));
      if (incorrectIds.length) ops.push(db.from('guesses').update({ is_correct: false }).in('id', incorrectIds));
      const results = await Promise.all(ops);
      const failed  = results.find(r => r.error);
      if (failed?.error) throw failed.error;
      return guesses.map(g => ({ ...g, is_correct: g.guess === correctAnswer }));
    },

    async applyRoundScores(roundId, correctAnswer, guesses, subjectPlayerId, eligibleGuessers) {
      if (!guesses) guesses = await this.getGuesses(roundId);
      const now = new Date().toISOString();
      const ops = [];

      const winners = guesses.filter(g => g.guess === correctAnswer);
      const losers  = guesses.filter(g => g.guess !== correctAnswer);

      if (winners.length) {
        const { data: winPlayers } = await db.from('players').select('id,score').in('id', winners.map(g => g.player_id));
        if (winPlayers) {
          ops.push(...winPlayers.map(p =>
            db.from('players').update({ score: (p.score ?? 0) + 1, updated_at: now }).eq('id', p.id)
          ));
        }
      }

      const totalEligible = eligibleGuessers ? eligibleGuessers.length : guesses.length;
      if (subjectPlayerId && totalEligible > 0) {
        const { data: subj } = await db.from('players').select('id,score').eq('id', subjectPlayerId).single();
        if (subj) {
          let subjectDelta = 0;
          if (winners.length === totalEligible) subjectDelta = 1;
          else if (losers.length === totalEligible) subjectDelta = -1;
          if (subjectDelta !== 0) {
            ops.push(db.from('players').update({ score: Math.max(0, (subj.score ?? 0) + subjectDelta), updated_at: now }).eq('id', subj.id));
          }
        }
      }

      if (ops.length) await Promise.all(ops);
    },
  };
}

module.exports = { createStore };
