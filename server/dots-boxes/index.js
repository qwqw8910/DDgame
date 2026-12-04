'use strict';

// ================================================================
//  點格棋 — 事件轉接（/dots-boxes namespace）
//
//  房間管理（建立/加入/踢人/重連/觀戰/房主轉移）全部委託給 server/room，
//  共用的推送／錯誤回報／封存清理由 lib/gameNamespace 處理。
//  rooms.app_id = 'dots-boxes'，max_players = 2；第 3 人起自動成為觀戰者。
//  規則全在 gameLogic.js（純函式）；本檔只負責：事件 → gameLogic、廣播狀態。
//  盤面沒有隱藏資訊，所有人（含觀戰者）收到同一份視圖，只有 mySeat 不同。
//  遊戲狀態只存在記憶體；server 重啟後房間會回到大廳。
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const L = require('./gameLogic');

function registerNamespace(io, db) {
  const kit = createGameNamespace(io, db, {
    path: '/dots-boxes', appId: 'dots-boxes', prefix: 'db', tag: 'DotsBoxes',
    GameError: L.GameError,
    spectatorsCanAct: true, // gameLogic 自己檢查是否為入座玩家
    newGame: () => ({ ...L.createGame(), names: {} }),
    viewFor(roomId, game, socket) {
      const { names, ...core } = game;
      const view = L.buildView(core, socket.data.playerId);
      view.names = names;
      view.hostId = kit.hostOf(roomId);
      view.online = Object.fromEntries(
        [...new Set([...game.players, ...kit.roomPlayers(roomId).map(p => p.id)])]
          .map(id => [id, kit.isConnected(roomId, id)]),
      );
      return view;
    },
  });
  const { pushState, roomPlayers, isHost, notice } = kit;

  const seatOpen = (roomId) => {
    const game = kit.getGame(roomId);
    const idle = !game || game.phase === 'waiting' || game.phase === 'finished';
    return idle && roomPlayers(roomId).length < L.MAX_PLAYERS;
  };

  function backToLobby(roomId, game, message) {
    L.resetGame(game);
    kit.setRoomStatus(roomId, 'waiting');
    if (message) notice(roomId, message);
    pushState(roomId);
    if (roomPlayers(roomId).length < L.MAX_PLAYERS) kit.offerSeatToSpectators(roomId);
  }

  kit.register({
    hooks: {
      minPlayers: L.MIN_PLAYERS,
      // 只有大廳／結算且座位未滿時能入座；其餘一律觀戰
      canJoinAsPlayer: seatOpen,
      spectatorCanUpgrade: seatOpen,

      buildGameState(roomId) {
        const game = kit.getGame(roomId);
        if (!game) return null;
        const { names, ...core } = game;
        return L.buildView(core, null);
      },

      onPlayerJoined(socket, roomId) {
        kit.ensureGame(roomId);
        pushState(roomId);
      },

      onSpectatorUpgraded(socket, roomId) {
        pushState(roomId);
      },

      onPlayerLeft(roomId, playerId, reason) {
        const game = kit.getGame(roomId);
        if (!game) return;
        if (reason === 'disconnect') return pushState(roomId); // 座位保留，等重連
        if (game.phase === 'playing' && L.forfeit(game, playerId, 'leave')) {
          kit.setRoomStatus(roomId, 'waiting');
          notice(roomId, `${game.names[playerId] ?? '對手'} 離開了，這局由你獲勝。`);
        }
        pushState(roomId);
        if (game.phase !== 'playing' && roomPlayers(roomId).length < L.MAX_PLAYERS) kit.offerSeatToSpectators(roomId);
      },
    },

    actions: {
      // 加入後索取視圖（觀戰者不會觸發 onPlayerJoined）
      sync: ({ roomId }) => pushState(roomId),

      'set-options': { host: true, run({ roomId, game }, { options }) {
        if (game.phase !== 'waiting') throw new L.GameError('BAD_PHASE', '遊戲開始後不能改設定');
        game.options = L.resolveOptions({ ...game.options, ...(options ?? {}) });
        pushState(roomId);
      } },

      start: { host: true, run({ roomId, game }) {
        L.startGame(game, roomPlayers(roomId).map(p => p.id));
        kit.setRoomStatus(roomId, 'playing');
        pushState(roomId);
      } },

      move({ roomId, game, playerId }, { edge }) {
        L.drawLine(game, playerId, edge);
        if (game.phase === 'finished') kit.setRoomStatus(roomId, 'waiting');
        pushState(roomId);
      },

      resign({ roomId, game, playerId }) {
        if (!L.forfeit(game, playerId, 'resign')) throw new L.GameError('BAD_PHASE', '現在不能投降');
        kit.setRoomStatus(roomId, 'waiting');
        pushState(roomId);
      },

      // 結算後任一玩家可回大廳（再來一局）；房主可在對局中途中止
      restart({ roomId, game, playerId }) {
        const playing = game.phase === 'playing';
        if (game.phase === 'waiting') throw new L.GameError('BAD_PHASE', '已經在大廳了');
        const isPlayer = roomPlayers(roomId).some(p => p.id === playerId);
        if (playing ? !isHost(roomId, playerId) : !isPlayer) {
          throw new L.GameError('FORBIDDEN', playing ? '只有房主可以中止對局' : '只有玩家可以這樣做');
        }
        backToLobby(roomId, game, playing ? '房主中止了對局，回到大廳。' : '');
      },
    },
  });

  return { games: kit.games };
}

module.exports = { registerNamespace };
