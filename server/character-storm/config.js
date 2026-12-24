'use strict';

// 默契字囊團 — 常數與可調時間

const MIN_PLAYERS   = 2;
const ROUND2_QUOTA  = 4;
const MAX_SEEN_WORD_IDS = 500; // 避免 drawWord 的 not-in 查詢過長

// themePreference 特殊值：-1 = 每局隨機挑一個主題；-2 = 全部主題混成一個題庫
const THEME_RANDOM = -1;
const THEME_ALL    = -2;

// 以可變物件匯出，讓測試可以縮短時間
const config = {
  timerMs:          90 * 1000, // 提示與作答階段的倒數
  guessGraceMs:     3000,      // 前端倒數歸零後，等自動送出的封包先到
  guesserOfflineMs: 15000,     // 猜題者斷線超過此時間仍未回來 → 跳過本題
  round2DelayMs:    2000,      // 第一輪猜錯後，停一下再進第二輪
};

module.exports = { MIN_PLAYERS, ROUND2_QUOTA, MAX_SEEN_WORD_IDS, THEME_RANDOM, THEME_ALL, config };
