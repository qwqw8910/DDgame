'use strict';

// ================================================================
//  遊戲 namespace 共用框架
//
//  各遊戲的 index.js 原本都各自重寫：房間查詢、socketsInRoom、每人視圖推送、
//  notice / error 回報、觀戰者升格提示、勝場計分、封存後清理遊戲狀態……
//  這裡收成一份，遊戲只需要描述「自己不一樣的地方」：
//
//    const kit = createGameNamespace(io, db, {
//      path: '/quoridor', appId: 'quoridor', prefix: 'qd', tag: 'Quoridor',
//      GameError: L.GameError,
//      newGame: () => ({ ...L.createGame(), names: {} }),
//      viewFor: (roomId, game, socket) => L.buildView(game, socket.data.playerId),
//      disposeGame: game => clearTimers(game),   // 可選：房間封存時清計時器
//      spectatorsCanAct: true,                    // 可選：觀戰者能不能送遊戲事件（預設 false）
//      snapshot: { version: 1, resume(roomId, game) { ... } },   // 可選：重啟後接回進度，見下方
//    });
//
//    kit.register({
//      hooks:   { canJoinAsPlayer, onPlayerLeft, ... },   // 傳給 server/room 的 hooks（appId 由框架補，房主也能「換個遊戲」）
//      actions: {
//        start: { host: true, run: ({ roomId, game, playerId, socket }, payload) => { ... } },
//        move:  ({ game, playerId }, { to }) => { L.movePawn(game, playerId, to); kit.pushState(roomId) },
//      },
//      onConnection(socket) { ... },   // 可選：不屬於「玩家動作」形式的特殊事件
//    });
//
//  actions 的 key 會自動加上前綴（start → qd:start）。handler 丟出的 GameError 會轉成
//  `<prefix>:error` 回給該玩家，其餘錯誤記 log 並回 INTERNAL；async handler 一樣適用。
//  onPlayerJoined、onSpectatorUpgraded、onPlayerRenamed、sync 有預設行為（推送最新視圖），需要多做事才自己定義。
//  玩家預設隨時可以改名；身分要保密的遊戲把 canRename 設成只在等待室回傳 true。
//  handler 只在「socket 已在該房間、遊戲狀態存在」時被呼叫；host: true 另外檢查房主
//  （host 也可以給字串，當作非房主時的錯誤訊息）。
//
//  較早的遊戲（懂我再說、字元風暴）逐一廣播事件、沒有「整份視圖」，用這些選項接上：
//    prefix: ''             事件名稱不加前綴（start_game、error…）
//    省略 viewFor           不推送 <prefix>:state，也沒有預設的 sync、onSpectatorUpgraded 與 onPlayerRenamed
//    roomIdOptional: true   client 沒帶 roomId 時，用這條連線目前所在的房間
//
//  snapshot：有填就會把遊戲狀態存檔，伺服器重啟後接回（lib/gameSnapshots.js）。狀態必須能轉成 JSON（不能有 Map／Set）。
//    version   狀態的格式改到舊存檔讀不了時加 1，舊存檔會被放棄；只是多一個有預設值的欄位不用加
//    resume    接回後呼叫：重新排計時器，截止時間先過一次 kit.graceDeadline()，讓大家有時間連回來
//    omit      不用存的欄位名稱（例：冷卻時間）
//  動作、hooks、pushState 之後會自動存檔；計時器裡改了狀態又沒有呼叫 pushState 的，自己呼叫 kit.touch(roomId)。
// ================================================================

const { registerRoomHandlers, socketsInRoom: roomSockets } = require('../room');
const EV = require('../room/events');
const { createGameResume, graceDeadline } = require('./gameResume');

const SWEEP_INTERVAL_MS = 5 * 60 * 1000;

function createGameNamespace(io, db, spec) {
  const {
    path, appId, prefix, tag = appId, GameError,
    newGame, viewFor = null, disposeGame, spectatorsCanAct = false, roomIdOptional = false,
  } = spec;
  if (!path || typeof prefix !== 'string' || !GameError || !newGame) {
    throw new Error('[gameNamespace] path / prefix / GameError / newGame 為必填');
  }

  const eventName = name => (prefix ? `${prefix}:${name}` : name);
  const ns = io.of(path);
  const games = {};
  let roomCache = null;
  let broadcast = null;
  let adoptNewer = null;

  // ── 房間資訊 ─────────────────────────────────────────────────
  const entryOf = roomId => roomCache?.getEntry(roomId) ?? null;
  const roomPlayers = roomId => entryOf(roomId)?.players ?? [];
  const roomSpectators = roomId => entryOf(roomId)?.spectators ?? [];
  const hostOf = roomId => entryOf(roomId)?.room?.host_player_id ?? null;
  const isHost = (roomId, playerId) => !!playerId && hostOf(roomId) === playerId;
  const setRoomStatus = (roomId, status) => roomCache?.updateRoom(roomId, { status });

  // ── 連線 ─────────────────────────────────────────────────────
  const socketsInRoom = roomId => roomSockets(ns, roomId);
  // 伺服器剛重啟、正在重連的人也算在線（room/restore.js），寬限時間過後才當成斷線
  const awaitingIds = roomId => [...(entryOf(roomId)?.awaiting ?? [])];
  const isConnected = (roomId, playerId) =>
    socketsInRoom(roomId).some(s => s.data.playerId === playerId) || awaitingIds(roomId).includes(playerId);
  const onlinePlayerIds = roomId =>
    [...socketsInRoom(roomId).filter(s => !s.data.isSpectator).map(s => s.data.playerId), ...awaitingIds(roomId)];

  // ── 遊戲狀態 ─────────────────────────────────────────────────
  const getGame = roomId => games[roomId] ?? null;
  function ensureGame(roomId) {
    if (!games[roomId]) games[roomId] = newGame(roomId);
    return games[roomId];
  }

  // 暱稱表：房內玩家 + 觀戰者；離開的人保留最後的暱稱（歷史紀錄、結算仍要顯示）
  function refreshNames(roomId, game) {
    if (!game.names) game.names = {};
    for (const p of roomPlayers(roomId)) game.names[p.id] = p.nickname;
    for (const s of roomSpectators(roomId)) game.names[s.id] = s.nickname;
  }

  // ── 推送 ─────────────────────────────────────────────────────
  const stateEvent = eventName('state');
  // 狀態變動後稍後存檔；重啟後由 resume 接回（沒填 spec.snapshot 就什麼都不做）
  const resume = createGameResume(db, { ...spec, tag }, games, {
    entryOf, roomPlayers, socketsInRoom, onlinePlayerIds, setRoomStatus, pushState,
    adoptNewer: roomId => adoptNewer?.(roomId),
  });
  const { touch } = resume;

  function emitState(socket, roomId = socket.data?.roomId) {
    const game = getGame(roomId);
    if (!game || !viewFor) return;
    socket.emit(stateEvent, viewFor(roomId, game, socket));
  }

  // 每位連線者各自收到自己的視圖（隱藏資訊由 viewFor 決定）
  function pushState(roomId) {
    const game = getGame(roomId);
    if (!game || !viewFor) return;
    touch(roomId);
    if (game.names) refreshNames(roomId, game);
    for (const s of socketsInRoom(roomId)) s.emit(stateEvent, viewFor(roomId, game, s));
  }

  function notice(roomId, message) {
    ns.to(roomId).emit(eventName('notice'), { message });
  }

  function emitError(socket, code, message) {
    socket.emit(eventName('error'), { code, message });
  }

  function fail(socket, err) {
    if (err instanceof GameError) return emitError(socket, err.code, err.message);
    console.error(`[${tag}]`, err);
    emitError(socket, 'INTERNAL', '伺服器發生錯誤');
  }

  function offerSeatToSpectators(roomId) {
    for (const s of socketsInRoom(roomId)) if (s.data.isSpectator) s.emit(EV.ROOM_SPECTATOR_CAN_JOIN);
  }

  // 結算：勝方每人 players.score +1（記憶體 + DB，平行寫入），再廣播玩家列表
  async function awardScores(roomId, winnerIds) {
    await Promise.all(winnerIds.map(async (id) => {
      const p = roomPlayers(roomId).find(x => x.id === id);
      if (!p) return;
      const score = (p.score ?? 0) + 1;
      roomCache.updatePlayer(roomId, id, { score });
      try {
        await db.from('players').update({ score, updated_at: new Date().toISOString() }).eq('id', id);
      } catch (err) {
        console.error(`[${tag}] score update:`, err.message);
      }
    }));
    broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });
  }

  // ── 預設的 hooks 與 actions（遊戲定義同名的就會覆寫）──────────
  const defaultHooks = {
    // 新加入／重連的人拿到自己的視圖，其他人更新人數
    onPlayerJoined(socket, roomId) {
      ensureGame(roomId);
      pushState(roomId);
    },
    // 隨時可以在房裡改名；身分要保密的遊戲覆寫成只在等待室開放
    canRename: () => true,
    ...(viewFor && {
      onSpectatorUpgraded(socket, roomId) { pushState(roomId); },
      onPlayerRenamed(roomId) { pushState(roomId); },
    }),
  };
  const defaultActions = viewFor && {
    // 索取最新視圖（切回前景、觀戰者加入後）；觀戰者能不能用跟著 spectatorsCanAct
    sync: ({ roomId }) => pushState(roomId),
  };

  // ── 註冊 ─────────────────────────────────────────────────────
  function register({ hooks = {}, actions = {}, onConnection } = {}) {
    const result = registerRoomHandlers(ns, db, resume.wrapHooks({ appId, canSwitchGame: true, ...defaultHooks, ...hooks }));
    roomCache = result.roomCache;
    broadcast = result.broadcast;
    adoptNewer = result.adoptNewer;

    const handlers = Object.entries({ ...defaultActions, ...actions }).map(([name, def]) => {
      const { run, host = false, allowSpectator = spectatorsCanAct } = typeof def === 'function' ? { run: def } : def;
      return { event: eventName(name), run, host, allowSpectator };
    });

    ns.on('connection', (socket) => {
      // 身分與遊戲狀態；不在房間、觀戰者（未開放時）或沒有遊戲 → null（安靜忽略）
      const ctxOf = (roomId, allowSpectator) => {
        const { playerId, isSpectator } = socket.data ?? {};
        if (!roomId || !playerId || socket.data.roomId !== roomId) return null;
        if (isSpectator && !allowSpectator) return null;
        const game = getGame(roomId);
        return game ? { socket, roomId, playerId, game } : null;
      };

      for (const { event, run, host, allowSpectator } of handlers) {
        socket.on(event, (payload = {}) => {
          try {
            const roomId = payload.roomId ?? (roomIdOptional ? socket.data?.roomId : undefined);
            const c = ctxOf(roomId, allowSpectator);
            if (!c) return;
            if (host && !isHost(c.roomId, c.playerId)) {
              throw new GameError('FORBIDDEN', typeof host === 'string' ? host : '只有房主可以這樣做');
            }
            const out = run(c, payload);
            touch(c.roomId);
            if (out && typeof out.then === 'function') out.then(() => touch(c.roomId), err => fail(socket, err));
          } catch (err) { fail(socket, err); }
        });
      }

      if (onConnection) onConnection(socket);
    });

    // 房間被 RoomCache 封存後，釋放對應的遊戲狀態與計時器
    const sweep = setInterval(() => {
      for (const roomId of Object.keys(games)) {
        if (roomCache.getEntry(roomId)) continue;
        try { disposeGame?.(games[roomId]); } catch (err) { console.error(`[${tag} sweep]`, err); }
        delete games[roomId];
        resume.forget(roomId);
      }
    }, SWEEP_INTERVAL_MS);
    sweep.unref();

    console.log(`[${tag}] ${path} namespace registered (RoomModule enabled)`);
    return kit;
  }

  const kit = {
    ns, games, register,
    get roomCache() { return roomCache; },
    get broadcast() { return broadcast; },
    entryOf, roomPlayers, roomSpectators, hostOf, isHost, setRoomStatus,
    socketsInRoom, isConnected, onlinePlayerIds,
    getGame, ensureGame, refreshNames, touch, graceDeadline,
    emitState, pushState, notice, emitError, fail, offerSeatToSpectators, awardScores,
  };
  return kit;
}

module.exports = { createGameNamespace };
