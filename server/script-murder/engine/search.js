'use strict';

// 劇本殺引擎 — 搜證：翻卡、深入調查、誰看得到哪張卡

const { GameError, scriptOf, isPlayer, clueDef, locationDef } = require('./state');

function requireSearch(game, pid) {
  if (!isPlayer(game, pid)) throw new GameError('NOT_PLAYER', '只有玩家可以搜證');
  if (game.phase !== 'act' || game.step !== 'search') throw new GameError('BAD_PHASE', '現在不是搜證時間');
  if ((game.points[pid] ?? 0) <= 0) throw new GameError('NO_POINTS', '這一幕的搜證點數用完了');
}

// 卡片在這一幕能不能被翻（地點開放、幕次到了、不是深入卡、還沒被拿走）
function isSearchable(game, c) {
  if (!c.location || c.deepOf || c.public || c.privateTo) return false;
  if (c.act > game.actIndex) return false;
  const loc = locationDef(game, c.location);
  return (loc?.fromAct ?? 0) <= game.actIndex;
}

function searchClue(game, pid, clueId) {
  requireSearch(game, pid);
  const c = clueDef(game, clueId);
  if (!c || !isSearchable(game, c)) throw new GameError('NO_CLUE', '這裡現在查不到東西');
  if (game.clues[c.id]) throw new GameError('TAKEN', '這張線索已經被別人拿走了');
  game.clues[c.id] = { owner: pid, public: false, act: game.actIndex };
  game.points[pid] -= 1;
  return c.id;
}

const canSee = (game, pid, clueId) => {
  const st = game.clues[clueId];
  return !!st && (st.public || st.owner === pid);
};

function deepClue(game, pid, parentId) {
  requireSearch(game, pid);
  if (!canSee(game, pid, parentId)) throw new GameError('NO_CLUE', '要先拿到這張線索，才能深入調查');
  const child = scriptOf(game).clues.find(c => c.deepOf === parentId);
  if (!child) throw new GameError('NO_DEEP', '這裡沒有更多可以查的了');
  if (game.clues[child.id]) throw new GameError('TAKEN', '已經有人深入調查過了');
  if (child.act > game.actIndex) throw new GameError('TOO_EARLY', '現在還查不出更多東西，之後的幕次再試試');
  game.clues[child.id] = { owner: pid, public: false, act: game.actIndex };
  game.points[pid] -= 1;
  return child.id;
}

module.exports = { isSearchable, canSee, searchClue, deepClue };
