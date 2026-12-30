'use strict';

// ================================================================
//  格子分配（純函式）
//
//  九宮格（grid）：每一輪只問兩件事：現在哪些格子可以畫、誰來畫。
//  角落要等相鄰的兩個十字格畫完；人選優先給目前畫最少的人。
//  有人離開時，沒畫的格子留在「還沒畫」裡，下一輪自然會分給別人。
// ================================================================

const { shuffle } = require('../../lib/shuffle');

const CROSS = ['T', 'R', 'B', 'L'];
const CORNER_SIDES = { TL: ['T', 'L'], TR: ['T', 'R'], BR: ['B', 'R'], BL: ['B', 'L'] };
const CORNERS = Object.keys(CORNER_SIDES);
const OUTER = [...CROSS, ...CORNERS];

// done：已經畫好的格子
function openCells(done) {
  const cross = CROSS.filter(c => !done.includes(c));
  const corners = CORNERS.filter(c => !done.includes(c) && CORNER_SIDES[c].every(s => done.includes(s)));
  return [...cross, ...corners];
}

// 這一輪誰畫哪格，回傳 { playerId: cell }
//   authors 這張圖已經畫好的格子是誰畫的（cell → playerId）
//   counts  每個人到目前為止畫了幾格外圍
function assignRound({ authors, players, counts, rng = Math.random }) {
  const cells = openCells(Object.keys(authors)).slice(0, players.length);
  // 一樣少的時候，畫中心的人先休息
  const rank = id => counts[id] * 2 + (authors.C === id ? 1 : 0);
  const drawers = shuffle(players, rng).sort((a, b) => rank(a) - rank(b)).slice(0, cells.length);

  // 盡量不要接到自己畫的邊：試幾種排法，挑衝突最少的
  const clash = order => order.filter((id, i) => (CORNER_SIDES[cells[i]] ?? ['C']).some(s => authors[s] === id)).length;
  let best = drawers;
  for (let i = 0; i < 12 && clash(best) > 0; i++) {
    const next = shuffle(drawers, rng);
    if (clash(next) < clash(best)) best = next;
  }
  return Object.fromEntries(best.map((id, i) => [id, cells[i]]));
}

// 切片（s3～s8）：幾個人就切幾片，全員同時畫，一輪就補完。位置每張圖重抽
const assignSlices = (players, rng = Math.random) =>
  Object.fromEntries(shuffle(players, rng).map((id, i) => [id, `S${i}`]));

module.exports = { CROSS, CORNERS, OUTER, openCells, assignRound, assignSlices };
