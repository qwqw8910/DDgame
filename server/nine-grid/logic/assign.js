'use strict';

// ================================================================
//  外圍怎麼切、誰來畫（純函式）
//
//  每個人有一張「自己的圖」（image.owner），只在最後畫它的正中央；外圍都由別人畫，
//  所以畫中間的人沒碰過那張圖。每一輪全員各畫一塊，N 個人、N 張圖剛好輪完。
// ================================================================

const { shuffle } = require('../../lib/shuffle');
const { slicePercent } = require('../config');

const GRID_CELLS = ['T', 'R', 'B', 'L', 'TL', 'TR', 'BR', 'BL'];
const TRIES = 30;

// 一張圖怎麼切：layout 是給前端的代號（vue-app 的 data/layouts.js），todo 是還沒畫的外圍
function cutImage(kind, players, rng = Math.random) {
  if (kind !== 'slices') return { layout: 'g', todo: shuffle(GRID_CELLS, rng) };
  const n = players - 1;
  return { layout: `m${n}-${slicePercent}-${Math.floor(rng() * 100)}`, todo: shuffle(Array.from({ length: n }, (_, i) => `S${i}`), rng) };
}

// 沒有人缺席時：每一輪整圈往後移一張，每人剛好把別人的圖都輪過
function rotate(images, players, round) {
  const n = images.length;
  if (n < 2 || players.length !== n || images.some(img => !img.todo.length || !players.includes(img.owner))) return null;
  const shift = 1 + round % (n - 1);
  return images.map((img, i) => [img.owner, images[(i + shift) % n]]);
}

// 有人斷線或離開：先補剩最多的圖，同一個人盡量不重複畫同一張。試幾種順序，挑最多人有得畫的
function greedy(images, players, rng) {
  let best = [];
  for (let t = 0; t < TRIES && best.length < players.length; t++) {
    const left = new Map(images.map(img => [img, img.todo.length]));
    const drew = (img, id) => Object.values(img.cells).filter(c => c.by === id).length;
    const pairs = [];
    for (const id of shuffle(players, rng)) {
      const [img] = shuffle(images.filter(i => i.owner !== id && left.get(i) > 0), rng)
        .sort((a, b) => left.get(b) - left.get(a) || drew(a, id) - drew(b, id));
      if (!img) continue;
      left.set(img, left.get(img) - 1);
      pairs.push([id, img]);
    }
    if (pairs.length > best.length) best = pairs;
  }
  return best;
}

// 這一輪誰畫哪張圖的哪一塊，並從 todo 拿掉。回傳 [[playerId, image, cell]]
function assignRound(images, players, round, rng = Math.random) {
  return (rotate(images, players, round) ?? greedy(images, players, rng)).map(([id, img]) => [id, img, img.todo.shift()]);
}

module.exports = { GRID_CELLS, cutImage, assignRound };
