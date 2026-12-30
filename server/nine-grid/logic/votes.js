'use strict';

// 投票與頒獎：每張圖三個獎項，每人每個獎項投一格

const { GameError } = require('../../lib/gameError');
const { awards } = require('../config');

// image.votes = { 獎項: { 投票的人: 格子 } }
function castVote(image, voterId, awardId, cell) {
  const award = awards.find(a => a.id === awardId);
  if (!award || !Object.hasOwn(image.cells, cell)) throw new GameError('BAD_VOTE', '沒有這個選項');
  if (award.outerOnly && cell === 'C') throw new GameError('BAD_VOTE', `「${award.title}」只能投外圍的格子`);
  if (image.cells[cell].by === voterId) throw new GameError('BAD_VOTE', '不能投自己畫的');
  (image.votes[awardId] ??= {})[voterId] = cell;
}

const hasVotedAll = (image, voterId) => awards.every(a => image.votes[a.id]?.[voterId]);

function countBy(values) {
  const counts = {};
  for (const v of values) counts[v] = (counts[v] ?? 0) + 1;
  return counts;
}

// 票數最高的（同票並列）；沒有票回傳 []
function top(counts) {
  const max = Math.max(0, ...Object.values(counts));
  return max ? Object.keys(counts).filter(k => counts[k] === max) : [];
}

// 一張圖的得獎格子：{ 獎項: [格子] }
const imageWinners = image => Object.fromEntries(
  awards.map(a => [a.id, top(countBy(Object.values(image.votes[a.id] ?? {})))]));

// 整場頒獎：同一個人在各張圖得到的票加總
function finalAwards(images) {
  return awards.flatMap(({ id, title, desc }) => {
    const authors = images.flatMap(img => Object.values(img.votes[id] ?? {}).map(cell => img.cells[cell].by));
    const counts = countBy(authors);
    const playerIds = top(counts);
    return playerIds.length ? [{ id, title, desc, playerIds, votes: counts[playerIds[0]] }] : [];
  });
}

module.exports = { castVote, hasVotedAll, imageWinners, finalAwards };
