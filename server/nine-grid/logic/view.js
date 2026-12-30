'use strict';

// 推給大家的狀態。每次變動都會送給每個人，所以只放小東西：
// 題目（含圖片網址）走 ng:board，筆跡走 ng:cells。

const { currentImage, authorsOf, isDrawing } = require('./phases');
const { imageWinners, finalAwards } = require('./votes');
const { slotView } = require('./notes');

function buildView(game, viewerId, now = Date.now()) {
  const image = currentImage(game);
  const showVotes = game.phase === 'result' || game.phase === 'finished';
  return {
    phase: game.phase,
    gameId: game.gameId,
    now, // 前端用來校正和伺服器的時差
    options: game.phase === 'waiting' ? game.options : null,
    playerIds: game.playerIds,
    imageIndex: game.imageIndex,
    imageCount: game.images.length,
    layout: image?.layout ?? null,
    authors: image && game.phase !== 'center' ? authorsOf(image) : {},
    tasks: isDrawing(game) ? game.tasks : {},
    submitted: game.submitted,
    hints: image?.cellHints ?? {},     // 格子 → 畫的人看到的說明 { by, text }
    titles: image && !isDrawing(game) ? image.titles : [],
    writing: slotView(game, viewerId), // 這一輪休息：要寫什麼
    lookEndsAt: game.lookEndsAt,
    endsAt: game.endsAt,
    myVotes: game.phase === 'vote' ? Object.fromEntries(
      Object.entries(image.votes).flatMap(([award, votes]) => (votes[viewerId] ? [[award, votes[viewerId]]] : []))) : {},
    winners: showVotes && image ? imageWinners(image) : null,
    awards: game.phase === 'finished' ? finalAwards(game.images) : null,
    allAuthors: game.phase === 'finished' ? game.images.map(authorsOf) : null,
  };
}

module.exports = { buildView };
