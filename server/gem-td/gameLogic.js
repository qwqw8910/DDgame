'use strict';

// ================================================================
//  甜點守衛戰（gem-td）— 純遊戲邏輯（不碰 socket / DB / 計時器，方便單元測試）
//
//  規格：docs/gem-td-spec.md
//  - 回合循環：建造（放 5 顆 → 保留 / 合成）→ 全員準備 → 出怪 → 下一回合
//  - 每人一張地圖：塔、路線、波次、金幣、品質、手上的寶石都獨立
//  - 血量模式：team 全隊共用；solo 各自計算，歸零的人出局，其他人繼續
//  - 放下的寶石就是障礙物，不能封死「起點 → 路徑點 1~5 → 終點」
//  - rng 與 now 由呼叫端注入；函式直接修改傳入的 game；違規丟 GameError
// ================================================================

//  實作分在 logic/ 底下；本檔只彙整對外 API。

const C = require('./config');
const { GameError, rollGems, boardOf, actorOf } = require('./logic/util');
const { isBuilderMode, moveBuilder, buildAt, demolishAt, cancelJobCommand, stepBuilders, builderFrame } = require('./logic/builders');
const { placeGem, undoable, undo, buyLife } = require('./logic/placement');
const { removeStone, keepGem, mergeGem, availableRecipes, combine, combineNotice, bossDownNotices, upgradeQuality, rerollGems, makeWish, upgradeResearch, swapWithStone } = require('./logic/shop');
const { createGame, resetGame, resolveOptions, startGame } = require('./logic/setup');
const { buildRecords } = require('./logic/results');
const { setReady, allReady, autoResolve, startWave, castSkill, setSpeed, setPaused, tick, finishWave, finishNow, startBossWave, leavePlayer } = require('./logic/wave');
const { resolveWatch, buildView, buildFrames } = require('./logic/view');

module.exports = {
  GameError,
  MIN_PLAYERS: C.MIN_PLAYERS,
  MAX_PLAYERS: C.MAX_PLAYERS,
  catalog: C.catalog,
  createGame, resetGame, resolveOptions, startGame, castSkill,
  placeGem: undoable(placeGem), keepGem: undoable(keepGem), mergeGem: undoable(mergeGem), combine: undoable(combine),
  combineNotice, bossDownNotices, availableRecipes, undo,
  boardOf, isBuilderMode, moveBuilder, buildAt, demolishAt, cancelJobCommand, stepBuilders, builderFrame,
  requestPlace: (game, playerId, ...args) => {
    if (isBuilderMode(game)) throw new GameError('USE_BUILDER', '請用建造者走過去蓋');
    return undoable(placeGem)(game, playerId, ...args);
  },
  boardOf, buildRecords, upgradeQuality: undoable(upgradeQuality), rerollGems, rollGems, makeWish: undoable(makeWish),
  upgradeResearch: undoable(upgradeResearch), removeStone: undoable(removeStone), swapWithStone: undoable(swapWithStone),
  buyLife: undoable(buyLife),
  setReady, allReady, autoResolve, startWave, setSpeed, setPaused, tick, finishWave, finishNow, startBossWave,
  leavePlayer, resolveWatch, actorOf, buildView, buildFrames,
};
