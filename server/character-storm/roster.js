'use strict';

// 默契字囊團 — 查在線狀態、把事件送給對的人

const S = require('./state');

function createRoster(kit) {
  const { ns } = kit;
  const room = roomId => ns.to(roomId);
  const isOnline = (roomId, playerId) =>
    kit.roomPlayers(roomId).find(p => p.id === playerId)?.is_online ?? false;
  const onlineProviders = (roomId, game) => S.providersOf(game).filter(p => isOnline(roomId, p.id));

  // 對每位有連線的玩家各送一次
  function eachSocket(players, send) {
    for (const player of players) {
      const sock = ns.sockets.get(player.socketId);
      if (sock) send(sock, player);
    }
  }

  const playerList = (roomId, game) => game.players.map(p => ({
    id: p.id, nickname: p.nickname, role: p.role, quota: p.quota, connected: isOnline(roomId, p.id),
  }));

  // 間諜身分只告知本人；非間諜也會收到事件（isSpy:false），避免從事件有無推測身分
  function emitSpyRole(sock, game, playerId) {
    if (!game.spy.spyId) return;
    const isSpy = game.spy.spyId === playerId;
    sock.emit('cs:spy-role', {
      isSpy,
      used:     isSpy ? game.spy.used : false,
      targetId: isSpy ? game.spy.targetId : null,
    });
  }
  const emitRole = (sock, player) => sock.emit('cs:role-assigned', { role: player.role, quota: player.quota });

  return { touch: kit.touch, room, isOnline, onlineProviders, eachSocket, playerList, emitSpyRole, emitRole };
}

module.exports = { createRoster };
