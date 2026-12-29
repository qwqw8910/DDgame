'use strict';

// 默契字囊團 — 猜題者打字即時轉給提示者看（提示者本來就看得到題目，不會洩漏答案）
// 打字事件很頻繁，不走 kit 的 actions：那條路每次都會排一次存檔

const S = require('./state');

const MAX_DRAFT = 20;

function createTyping(kit, roster) {
  const send = (sock, game) => sock.emit('cs:guess-typing', { text: game.guessDraft });

  function relay(socket, { roomId, text }) {
    if (socket.data?.roomId !== roomId || typeof text !== 'string') return;
    const game = kit.getGame(roomId);
    if (!game || !S.ANSWER_PHASES.includes(game.roundPhase)) return;
    if (S.getCurrentGuesser(game)?.id !== socket.data.playerId) return;
    game.guessDraft = [...text].slice(0, MAX_DRAFT).join('');
    roster.eachSocket(S.providersOf(game), sock => send(sock, game));
  }

  return {
    onConnection: socket => socket.on('cs:guess-typing', payload => relay(socket, payload)),
    send, // 提示者重連時補發
  };
}

module.exports = { createTyping };
