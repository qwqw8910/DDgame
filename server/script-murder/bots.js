'use strict';

// 劇本殺 — 電腦玩家（單人測試用）：搜證時翻一張卡、投票時隨機投。不說話、不影響「全員準備」。
// 每個步驟只排一次動作；排好的動作執行前會確認步驟沒變。

const E = require('./engine');

// 電腦動作的延遲倍率（整合測試設小一點加速）
const BOT_DELAY = Number(process.env.SM_BOT_DELAY ?? 1);

const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const stepKey = game => `${game.gameNo}|${game.phase}|${game.actIndex}|${game.step}`;

// 這一步 bot 要做的事；不用動作時回傳 null
function actionFor(game, bot) {
  const randomSuspect = () => pick(E.scriptOf(game).roles.filter(r => r.suspect && r.id !== game.roleOf[bot])).id;
  if (game.phase === 'vote') return () => E.castVote(game, bot, randomSuspect());
  if (game.phase !== 'act') return null;
  if (game.step === 'poll') return () => E.castPoll(game, bot, randomSuspect());
  if (game.step === 'search') {
    // 翻一張還沒人拿的卡；線索不能公開，內容只有電腦自己知道
    return () => {
      const avail = E.scriptOf(game).clues.filter(c => E.isSearchable(game, c) && !game.clues[c.id]);
      if (!avail.length || (game.points[bot] ?? 0) <= 0) return;
      E.searchClue(game, bot, pick(avail).id);
    };
  }
  return null;
}

/**
 * @param {object} deps
 * @param {(roomId: string) => object|null} deps.getGame
 * @param {(roomId: string, game: object) => void} deps.onActed  電腦動作之後呼叫（推送狀態、檢查推進）
 * @returns {(roomId: string, game: object) => void} 狀態每次變動後呼叫
 */
function createBotDriver({ getGame, onActed }) {
  return function driveBots(roomId, game) {
    const key = stepKey(game);
    if (game._botKey === key) return;
    game._botKey = key;
    const plan = game.bots.map(bot => actionFor(game, bot)).filter(Boolean);
    plan.forEach((act, i) => {
      const t = setTimeout(() => {
        if (getGame(roomId) !== game || stepKey(game) !== key) return;
        try { act(); } catch (err) { if (!(err instanceof E.GameError)) console.error('[ScriptMurder bot]', err); }
        onActed(roomId, game);
      }, Math.round((800 + i * 700 + Math.random() * 800) * BOT_DELAY));
      t.unref?.();
    });
  };
}

module.exports = { createBotDriver };
