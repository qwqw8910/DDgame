'use strict';

// ================================================================
//  步步為營 — 事件轉接（/quoridor namespace）
//
//  房間管理（建立/加入/踢人/重連/觀戰/房主轉移）全部委託給 server/room，
//  共用的推送／錯誤回報／封存清理由 lib/gameNamespace 處理。
//  rooms.app_id = 'quoridor'，max_players = 4（由前端建房時帶入）。
//  server/room 只用 max_players 擋「滿房」、開始人數完全由遊戲層決定，
//  所以「實際開局人數 = options.players（2 或 4）」在這裡處理：
//  座位數已達 options.players 時，後到的人自動成為觀戰者（canJoinAsPlayer）。
//  規則全在 gameLogic.js（純函式）；本檔只負責：事件 → gameLogic、廣播狀態。
//  盤面沒有隱藏資訊，所有人（含觀戰者）收到同一份視圖，只有 mySeat／legalMoves 不同。
//  遊戲狀態只存在記憶體；server 重啟後房間會回到大廳。
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const L = require('./gameLogic');

function registerNamespace(io, db) {
  const kit = createGameNamespace(io, db, {
    path: '/quoridor', appId: 'quoridor', prefix: 'qd', tag: 'Quoridor',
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

  // 大廳／結算階段且座位未滿（座位數 = options.players）才能入座
  const seatOpen = (roomId) => {
    const game = kit.getGame(roomId);
    const idle = !game || game.phase === 'waiting' || game.phase === 'finished';
    const seats = game?.options.players ?? L.DEFAULT_OPTIONS.players;
    return idle && roomPlayers(roomId).length < seats;
  };

  function backToLobby(roomId, game, message) {
    L.resetGame(game);
    kit.setRoomStatus(roomId, 'waiting');
    if (message) notice(roomId, message);
    pushState(roomId);
    if (seatOpen(roomId)) kit.offerSeatToSpectators(roomId);
  }

  function afterAction(roomId, game) {
    if (game.phase === 'finished') kit.setRoomStatus(roomId, 'waiting');
    pushState(roomId);
  }

  kit.register({
    hooks: {
      minPlayers: L.MIN_PLAYERS,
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
          const name = game.names[playerId] ?? '對手';
          if (game.phase === 'finished') {
            kit.setRoomStatus(roomId, 'waiting');
            notice(roomId, game.winner === null
              ? `${name} 離開了，對局結束。`
              : `${name} 離開了，這局由${game.options.players === 2 ? '你' : '剩下的人'}獲勝。`);
          }
          // 4 人局有人離開但局繼續：前端比對視圖的 active 名單自己提示，這裡不重複發通知
        }
        pushState(roomId);
        if (seatOpen(roomId)) kit.offerSeatToSpectators(roomId);
      },
    },

    actions: {
      // 加入後索取視圖（觀戰者不會觸發 onPlayerJoined）
      sync: ({ roomId }) => pushState(roomId),

      'set-options': { host: true, run({ roomId, game }, { options }) {
        if (game.phase !== 'waiting') throw new L.GameError('BAD_PHASE', '遊戲開始後不能改設定');
        const next = L.resolveOptions({ ...game.options, ...(options ?? {}) });
        const seated = roomPlayers(roomId).length;
        if (next.players < seated) {
          throw new L.GameError('TOO_MANY_PLAYERS', `目前已有 ${seated} 人入座，無法改成 ${next.players} 人局`);
        }
        game.options = next;
        pushState(roomId);
        if (seatOpen(roomId)) kit.offerSeatToSpectators(roomId);
      } },

      start: { host: true, run({ roomId, game }) {
        L.startGame(game, roomPlayers(roomId).map(p => p.id));
        kit.setRoomStatus(roomId, 'playing');
        pushState(roomId);
      } },

      move({ roomId, game, playerId }, { to }) {
        L.movePawn(game, playerId, to);
        afterAction(roomId, game);
      },

      wall({ roomId, game, playerId }, { wall }) {
        L.placeWall(game, playerId, wall);
        afterAction(roomId, game);
      },

      resign({ roomId, game, playerId }) {
        if (!L.forfeit(game, playerId, 'resign')) throw new L.GameError('BAD_PHASE', '現在不能投降');
        afterAction(roomId, game);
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
