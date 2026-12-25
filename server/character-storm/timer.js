'use strict';

// 默契字囊團 — 階段倒數
// 只在階段開始（與重連）時送一次剩餘毫秒，前端用本地時鐘倒數；
// 送相對值而非截止時間戳，避免前後端時鐘不同步

const { config } = require('./config');

const remainingMs = game => (game.timerEndsAt ? Math.max(0, game.timerEndsAt - Date.now()) : 0);

function emitTimer(target, game) {
  target.emit('cs:timer', { remainingMs: remainingMs(game) });
}

function clearTimer(game) {
  if (game._timerHandle) { clearTimeout(game._timerHandle); game._timerHandle = null; }
  game.timerEndsAt = null;
}

// target：要通知的對象（全房）；graceMs：倒數歸零後再等一下才由伺服器代為結算；ms：倒數多久
function startTimer(target, game, onExpire, graceMs = 0, ms = config.timerMs) {
  clearTimer(game);
  game.timerEndsAt = Date.now() + ms;
  emitTimer(target, game);
  game._timerHandle = setTimeout(async () => {
    game._timerHandle = null;
    game.timerEndsAt  = null;
    try { await onExpire(); } catch (err) { console.error('[CS timer]', err.message); }
  }, ms + graceMs);
}

function clearOfflineSkip(game) {
  clearTimeout(game._guesserOfflineHandle);
  game._guesserOfflineHandle = null;
}

// 房間封存時清掉所有計時器
function disposeTimers(game) {
  clearTimer(game);
  clearOfflineSkip(game);
}

module.exports = { remainingMs, emitTimer, clearTimer, startTimer, clearOfflineSkip, disposeTimers };
