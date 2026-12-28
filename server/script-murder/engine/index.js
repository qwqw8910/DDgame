'use strict';

// ================================================================
//  劇本殺 — 遊戲狀態機（純邏輯，不碰 socket）
//
//  lobby ─start─▶ reading（序章、序幕旁白、手冊）─▶ act[0..N]（brief → search → discuss → poll）─▶ vote ─▶ reveal
//
//  brief（劇情與必說）是一串依序進行的項目：本幕劇情 → 逐一公布本幕道具 → 輪流發言（偵探先開場）。
//  不倒數：由房主按「下一個」往下（nextBriefItem），輪到的真人也可以自己按「我說完了」。
//  advance() 跳過整個步驟；tick() 是計時到點時呼叫的那個（brief 沒有計時）。
//
//  時間一律由呼叫端傳入 now（毫秒），方便測試。計時器由 ../index.js 依 game.endsAt 排程，
//  到點呼叫 advance()。「全員準備」的判斷只算在線玩家，由 index.js 傳入 onlineIds。
// ================================================================

//  檔案：state 狀態與查詢 ← lobby 大廳／開局、brief 劇情項目、search 搜證、vote 投票結算 ← flow 流程推進
//  外面一律 require('./engine')，不要直接引用裡面的檔案。

const { GameError, createGame, scriptOf, roleDef, roleOfPlayer, isPlayer, currentAct, pointsMax, briefItem } = require('./state');

module.exports = {
  GameError, createGame, scriptOf, roleDef, roleOfPlayer, isPlayer, currentAct, pointsMax, briefItem,
  ...require('./lobby'),
  ...require('./flow'),
  ...require('./search'),
  ...require('./vote'),
};
