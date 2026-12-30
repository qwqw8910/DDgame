'use strict';

// 秒數與上限；前後端都要用的放在 protocol/nine-grid.json
const P = require('../protocol/nine-grid.json');

module.exports = {
  ...P,
  // 中間久、旁邊短是刻意的：越趕越好笑
  DRAW_MS: { center: 60_000, cross: 35_000, corner: 30_000, slice: 40_000 },
  LOOK_MS: 3_000,            // 開畫前看清楚殘邊，不算在作畫時間裡
  SUBMIT_GRACE_MS: 2_000,    // 時間到之後等自動送出的封包
  OFFLINE_GRACE_MS: 5_000,   // 在線的人都畫好了，斷線的人再等多久
  REVEAL_MS: P.revealMs.full + P.revealMs.replay + P.revealMs.compare,
  VOTE_MS: 15_000,
  RESULT_MS: 6_000,          // 每張圖投票後公布得獎的格子
  PHOTO_WAIT_MS: 4000, // 開局時最多等照片多久，資料庫沒反應就改用文字題目
};
