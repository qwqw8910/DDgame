'use strict';

// ================================================================
//  休息的人寫的一句話（只有九宮格；切片沒有人休息）
//
//  還有下一張圖 → 看下一張的原圖寫說明（hint），輪到那張時發給畫的人
//  已經是最後一張 → 替這張圖取名字（title），揭曉時顯示
//
//  game.slots[玩家] = { round, image, kind }。輪到他畫的下一輪也留著，
//  這樣時間到才自動送出的那一句還收得進來。
// ================================================================

const { GameError } = require('../../lib/gameError');
const { shuffle } = require('../../lib/shuffle');
const { noteChars } = require('../config');

const LIST = { hint: 'hints', title: 'titles' };

// 每次外圍開新的一輪時呼叫；resting = 這一輪沒有畫的人
function openSlots(game, resting) {
  game.round++;
  const last = game.imageIndex + 1 >= game.images.length;
  const slot = last ? { image: game.imageIndex, kind: 'title' } : { image: game.imageIndex + 1, kind: 'hint' };
  for (const id of resting) game.slots[id] = { round: game.round, ...slot };
}

// 說明要趕在那張圖開始之前；名字到投票結束前都收
function isOpen(game, { image, kind }) {
  if (kind === 'hint') return image > game.imageIndex && game.phase !== 'finished';
  return image === game.imageIndex && ['outer', 'reveal', 'vote'].includes(game.phase);
}

const cleanText = text => (typeof text === 'string' ? [...text.replace(/[\s\p{C}]+/gu, ' ').trim()].slice(0, noteChars).join('') : '');

// 文字題目：「泡溫泉的水豚」的「泡溫泉」「水豚」都不能寫；單獨一個「人」太常用，不擋
const spoils = (topic, text) => topic.type === 'word'
  && topic.word.split('的').some(part => part && part !== '人' && text.replaceAll(' ', '').includes(part));

// 同一輪重送就蓋掉前一句。沒有收下回傳 false
function writeNote(game, playerId, { round, text }) {
  const slot = game.slots[playerId];
  const line = cleanText(text);
  if (!slot || slot.round !== round || !line || !isOpen(game, slot)) return false;
  const image = game.images[slot.image];
  if (slot.kind === 'hint' && spoils(image.topic, line)) throw new GameError('BAD_NOTE', '說明裡不能寫出題目');
  const list = LIST[slot.kind];
  image[list] = [...image[list].filter(n => n.by !== playerId || n.round !== round), { by: playerId, round, text: line }];
  return true;
}

// 這一輪畫的人各發一句：先發最少人拿到的，盡量不發給寫的人自己。drawn = { 玩家: 格子 }
function dealNotes(image, drawn, rng = Math.random) {
  if (!image.hints.length) return;
  const used = n => Object.values(image.cellHints).filter(h => h.by === n.by && h.round === n.round).length;
  for (const [playerId, cell] of Object.entries(drawn)) {
    const rank = n => used(n) * 2 + (n.by === playerId ? 1 : 0);
    [image.cellHints[cell]] = shuffle(image.hints, rng).sort((a, b) => rank(a) - rank(b));
  }
}

// 給這位玩家看的：這一輪要寫什麼、已經送出的內容
function slotView(game, playerId) {
  const slot = game.slots[playerId];
  if (game.phase !== 'outer' || game.tasks[playerId] || slot?.round !== game.round) return null;
  const sent = game.images[slot.image][LIST[slot.kind]].find(n => n.by === playerId && n.round === slot.round);
  return { ...slot, text: sent?.text ?? '' };
}

module.exports = { openSlots, writeNote, dealNotes, slotView };
