'use strict';

// 洗牌（Fisher–Yates）：回傳新陣列，不改原本的。rng 可換成固定亂數，測試才能重現結果
function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

module.exports = { shuffle };
