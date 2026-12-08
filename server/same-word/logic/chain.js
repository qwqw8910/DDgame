'use strict';

// 接龍模式專屬規則：用過的詞不能再寫、全員同詞提早結束

const { MIN_PLAYERS, CHAIN_ROUNDS, wordKey, participantsOf } = require('./core');

// 接龍：前面各輪出現過的詞 key，本輪不可再寫
function usedKeys(game) {
  const keys = new Set();
  for (const r of game.rounds) for (const w of Object.values(r.words)) if (w) keys.add(wordKey(w));
  return keys;
}

// 接龍揭曉後的下一步：'chain' 或 null（結束）
function nextChainStep(game) {
  if (game.allSameAt || participantsOf(game).length < MIN_PLAYERS) return null;
  return game.promptIndex < CHAIN_ROUNDS ? 'chain' : null;
}

module.exports = { usedKeys, nextChainStep };
