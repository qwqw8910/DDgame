'use strict';

// 遊戲規則錯誤：handler 丟出後由 lib/gameNamespace.js 轉成 <prefix>:error 回給該玩家
class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

module.exports = { GameError };
