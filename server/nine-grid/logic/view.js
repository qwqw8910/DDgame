'use strict';

// 推給大家的狀態。每次變動都會送給每個人，所以只放小東西：
// 題目（含圖片網址）走 ng:board，筆跡走 ng:cells。

const { authorsOf, isDrawing, roundTotal } = require('./phases');
const { imageWinners, finalAwards } = require('./votes');

function buildView(game, viewerId, now = Date.now()) {
  // 作畫時看自己手上那張；揭曉後大家看同一張
  const drawing = isDrawing(game);
  const imageIndex = drawing ? game.tasks[viewerId]?.image ?? -1 : game.imageIndex;
  const image = game.images[imageIndex] ?? null;
  const shown = game.images.flatMap((img, i) => (img.dropped ? [] : [i]));
  const showVotes = game.phase === 'result' || game.phase === 'finished';
  return {
    phase: game.phase,
    gameId: game.gameId,
    now, // 前端用來校正和伺服器的時差
    options: game.phase === 'waiting' ? game.options : null,
    playerIds: game.playerIds,
    imageIndex,
    imageNo: shown.indexOf(imageIndex) + 1, // 揭曉第幾張（跳過不玩的）
    imageCount: shown.length,
    round: game.round,
    roundTotal: roundTotal(game),
    layout: image?.layout ?? null,
    authors: image ? authorsOf(image) : {},
    tasks: drawing ? game.tasks : {},
    submitted: game.submitted,
    lookEndsAt: game.lookEndsAt,
    endsAt: game.endsAt,
    myVotes: game.phase === 'vote' ? Object.fromEntries(
      Object.entries(image.votes).flatMap(([award, votes]) => (votes[viewerId] ? [[award, votes[viewerId]]] : []))) : {},
    winners: showVotes && image ? imageWinners(image) : null,
    awards: game.phase === 'finished' ? finalAwards(game.images) : null,
    allAuthors: game.phase === 'finished' ? Object.fromEntries(shown.map(i => [i, authorsOf(game.images[i])])) : null,
  };
}

module.exports = { buildView };
