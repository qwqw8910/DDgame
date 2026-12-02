'use strict';

// ================================================================
//  步步為營 — 事件轉接（/quoridor namespace）
//
//  房間管理（建立/加入/踢人/重連/觀戰/房主轉移）全部委託給 server/room，
//  rooms.app_id = 'quoridor'，max_players = 4（由前端建房時帶入）。
//  server/room 只用 max_players 擋「滿房」、開始人數完全由遊戲層決定，
//  所以「實際開局人數 = options.players（2 或 4）」在這裡處理：
//  座位數已達 options.players 時，後到的人自動成為觀戰者（canJoinAsPlayer）。
//  規則全在 gameLogic.js（純函式）；本檔只負責：事件 → gameLogic、廣播狀態。
//  盤面沒有隱藏資訊，所有人（含觀戰者）收到同一份視圖，只有 mySeat／legalMoves 不同。
//  遊戲狀態只存在記憶體；server 重啟後房間會回到大廳。
// ================================================================

const { registerRoomHandlers } = require('../room');
const EV = require('../room/events');
const L = require('./gameLogic');

const APP_ID = 'quoridor';
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;

const games = {};
const getGame = roomId => games[roomId] ?? null;

function registerNamespace(io, db) {
  const ns = io.of('/quoridor');
  let _roomCache = null;

  const entryOf = roomId => _roomCache?.getEntry(roomId) ?? null;
  const roomPlayers = roomId => entryOf(roomId)?.players ?? [];
  const roomSpectators = roomId => entryOf(roomId)?.spectators ?? [];
  const hostOf = roomId => entryOf(roomId)?.room?.host_player_id ?? null;
  const isHost = (roomId, playerId) => hostOf(roomId) === playerId;

  const socketsInRoom = roomId => Array.from(ns.sockets.values()).filter(s => s.data?.roomId === roomId);
  const isConnected = (roomId, playerId) => socketsInRoom(roomId).some(s => s.data.playerId === playerId);

  function ensureGame(roomId) {
    if (!games[roomId]) games[roomId] = { ...L.createGame(), names: {} };
    return games[roomId];
  }

  function refreshNames(roomId, game) {
    for (const p of roomPlayers(roomId)) game.names[p.id] = p.nickname;
    for (const s of roomSpectators(roomId)) game.names[s.id] = s.nickname;
  }

  function viewFor(roomId, game, playerId) {
    const { names, ...core } = game;
    const view = L.buildView(core, playerId);
    view.names = names;
    view.hostId = hostOf(roomId);
    view.online = Object.fromEntries(
      [...new Set([...game.players, ...roomPlayers(roomId).map(p => p.id)])]
        .map(id => [id, isConnected(roomId, id)]),
    );
    return view;
  }

  function pushState(roomId) {
    const game = getGame(roomId);
    if (!game) return;
    refreshNames(roomId, game);
    for (const s of socketsInRoom(roomId)) s.emit('qd:state', viewFor(roomId, game, s.data.playerId));
  }

  function notice(roomId, message) {
    ns.to(roomId).emit('qd:notice', { message });
  }

  function fail(socket, err) {
    if (err instanceof L.GameError) {
      socket.emit('qd:error', { code: err.code, message: err.message });
    } else {
      console.error('[Quoridor]', err);
      socket.emit('qd:error', { code: 'INTERNAL', message: '伺服器發生錯誤' });
    }
  }

  function offerSeatToSpectators(roomId) {
    for (const s of socketsInRoom(roomId)) if (s.data.isSpectator) s.emit(EV.ROOM_SPECTATOR_CAN_JOIN);
  }

  // 大廳／結算階段且座位未滿（座位數 = options.players）才能入座
  const seatOpen = (roomId) => {
    const game = getGame(roomId);
    const idle = !game || game.phase === 'waiting' || game.phase === 'finished';
    const seats = game?.options.players ?? L.DEFAULT_OPTIONS.players;
    return idle && roomPlayers(roomId).length < seats;
  };

  function backToLobby(roomId, game, message) {
    L.resetGame(game);
    _roomCache.updateRoom(roomId, { status: 'waiting' });
    if (message) notice(roomId, message);
    pushState(roomId);
    if (seatOpen(roomId)) offerSeatToSpectators(roomId);
  }

  // ── 房間 Hooks ───────────────────────────────────────────────
  const hooks = {
    appId:      APP_ID,
    minPlayers: L.MIN_PLAYERS,

    canJoinAsPlayer: seatOpen,
    spectatorCanUpgrade: seatOpen,

    buildGameState(roomId) {
      const game = getGame(roomId);
      if (!game) return null;
      const { names, ...core } = game;
      return L.buildView(core, null);
    },

    async onPlayerJoined(socket, roomId) {
      ensureGame(roomId);
      pushState(roomId);
    },

    onSpectatorUpgraded(socket, roomId) {
      pushState(roomId);
    },

    onPlayerLeft(roomId, playerId, reason) {
      const game = getGame(roomId);
      if (!game) return;
      if (reason === 'disconnect') return pushState(roomId); // 座位保留，等重連
      if (game.phase === 'playing' && L.forfeit(game, playerId, 'leave')) {
        const name = game.names[playerId] ?? '對手';
        if (game.phase === 'finished') {
          _roomCache.updateRoom(roomId, { status: 'waiting' });
          notice(roomId, game.winner === null
            ? `${name} 離開了，對局結束。`
            : `${name} 離開了，這局由${game.options.players === 2 ? '你' : '剩下的人'}獲勝。`);
        } else {
          notice(roomId, `${name} 離開了，棋子退場，擋板保留。`);
        }
      }
      pushState(roomId);
      if (seatOpen(roomId)) offerSeatToSpectators(roomId);
    },
  };

  const { roomCache } = registerRoomHandlers(ns, db, hooks);
  _roomCache = roomCache;

  // ── 遊戲事件 ─────────────────────────────────────────────────
  ns.on('connection', (socket) => {
    const ctx = (roomId) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId || socket.data.roomId !== roomId) return null;
      const game = getGame(roomId);
      return game ? { playerId, game } : null;
    };
    const asHost = (roomId) => {
      const c = ctx(roomId);
      if (c && !isHost(roomId, c.playerId)) throw new L.GameError('FORBIDDEN', '只有房主可以這樣做');
      return c;
    };
    const afterAction = (roomId, game) => {
      if (game.phase === 'finished') _roomCache.updateRoom(roomId, { status: 'waiting' });
      pushState(roomId);
    };

    // 加入後索取視圖（觀戰者不會觸發 onPlayerJoined）
    socket.on('qd:sync', ({ roomId } = {}) => {
      const c = ctx(roomId); if (!c) return;
      pushState(roomId);
    });

    socket.on('qd:set-options', ({ roomId, options } = {}) => {
      try {
        const c = asHost(roomId); if (!c) return;
        if (c.game.phase !== 'waiting') throw new L.GameError('BAD_PHASE', '遊戲開始後不能改設定');
        const next = L.resolveOptions({ ...c.game.options, ...(options ?? {}) });
        const seated = roomPlayers(roomId).length;
        if (next.players < seated) {
          throw new L.GameError('TOO_MANY_PLAYERS', `目前已有 ${seated} 人入座，無法改成 ${next.players} 人局`);
        }
        c.game.options = next;
        pushState(roomId);
        if (seatOpen(roomId)) offerSeatToSpectators(roomId);
      } catch (err) { fail(socket, err); }
    });

    socket.on('qd:start', ({ roomId } = {}) => {
      try {
        const c = asHost(roomId); if (!c) return;
        const ids = roomPlayers(roomId).map(p => p.id);
        L.startGame(c.game, ids);
        _roomCache.updateRoom(roomId, { status: 'playing' });
        pushState(roomId);
      } catch (err) { fail(socket, err); }
    });

    socket.on('qd:move', ({ roomId, to } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.movePawn(c.game, c.playerId, to);
        afterAction(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });

    socket.on('qd:wall', ({ roomId, wall } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.placeWall(c.game, c.playerId, wall);
        afterAction(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });

    socket.on('qd:resign', ({ roomId } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        if (!L.forfeit(c.game, c.playerId, 'resign')) throw new L.GameError('BAD_PHASE', '現在不能投降');
        afterAction(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });

    // 結算後任一玩家可回大廳（再來一局）；房主可在對局中途中止
    socket.on('qd:restart', ({ roomId } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        const playing = c.game.phase === 'playing';
        if (c.game.phase === 'waiting') throw new L.GameError('BAD_PHASE', '已經在大廳了');
        const isPlayer = roomPlayers(roomId).some(p => p.id === c.playerId);
        if (playing ? !isHost(roomId, c.playerId) : !isPlayer) {
          throw new L.GameError('FORBIDDEN', playing ? '只有房主可以中止對局' : '只有玩家可以這樣做');
        }
        backToLobby(roomId, c.game, playing ? '房主中止了對局，回到大廳。' : '');
      } catch (err) { fail(socket, err); }
    });
  });

  // 房間被 RoomCache 封存後，釋放對應的遊戲狀態
  const sweep = setInterval(() => {
    for (const roomId of Object.keys(games)) {
      if (_roomCache.getEntry(roomId)) continue;
      delete games[roomId];
    }
  }, SWEEP_INTERVAL_MS);
  sweep.unref();

  console.log('[Quoridor] /quoridor namespace registered (RoomModule enabled)');
  return { games };
}

module.exports = { registerNamespace };
