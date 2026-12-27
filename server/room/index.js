'use strict';

// ================================================================
//  統一房間模組 — 核心入口
//
//  使用方式：
//    const { registerRoomHandlers } = require('./room');
//    registerRoomHandlers(namespace, db, hooks);
//
//  hooks（全部可選）：
//    hooks.appId               {string}   app 識別字串，設定後拒絕跨遊戲房間（未設則不驗證）
//    hooks.minPlayers          {number}   最低玩家數，預設 2（遊戲開始後，踢人不能讓人數低於這個數字）
//    hooks.isWaiting           {fn}       (roomId) => boolean  是否還在等待室；未設則看 room.status === 'waiting'
//    hooks.canJoinAsPlayer      {fn}       (roomId) => boolean
//    hooks.spectatorCanUpgrade  {fn}       (roomId) => boolean
//    hooks.buildGameState       {fn}       (roomId) => object|null
//    hooks.onPlayerJoined       {fn}       (socket, roomId, playerId, isReconnect)
//    hooks.onPlayerLeft         {fn}       (roomId, playerId, reason)
//    hooks.onSpectatorUpgraded  {fn}       (socket, roomId, playerId)
//    hooks.onHostChanged        {fn}       (roomId, newHostId)  房主轉移後（主動移交、離開、斷線逾時）
//    hooks.resolvePlayerId      {fn}       ({ roomId, nickname, playerId }) => string
//                                           由後端決定實際使用的 playerId（例：用「房號+暱稱」
//                                           推導，使同名者換裝置仍為同一人）。未設則由 secret 算出（見 identity.js）。
//                                           前端須以 room:join-ack 的 myPlayerId 為準。
//    hooks.maxPlayers           {number}   房間人數上限的最大值；前端帶更大的值會被壓回這個數字
//    hooks.idleAction           {string}   全員離線逾時後：'archive'（預設，封存）| 'evict'（只釋放快取）
//    hooks.idleMs               {number}   全員離線多久後觸發 idleAction，預設 30 分鐘
//    hooks.canRename            {fn}       (roomId) => boolean  現在能不能在房裡改名；未設則不開放（見 rename.js）
//    hooks.onPlayerRenamed      {fn}       (roomId, playerId, nickname)  玩家改名後
//    hooks.canSwitchGame        {boolean}  房主可以「換個遊戲」，把全房帶到另一款（見 switchGame.js；gameNamespace 會打開）
//    hooks.onRoomOpened         {fn}       (roomId, people)  從別款搬過來的新房間剛開好、還沒有人到；people = 要來的人數
//    hooks.loadSaved / loadNewer / onRestored   重啟後接回進度，由 lib/gameNamespace 提供（見 restore.js）
// ================================================================

const { RoomCache } = require('./RoomCache');
const EV = require('./events');
const { guardSocket } = require('../lib/socketGuard');
const { claimPlayerId, validSecret } = require('./identity');
const { createRestorer } = require('./restore');
const { createGameSwitch } = require('./switchGame');
const { createRename } = require('./rename');

// 以可變物件匯出，讓測試可以縮短時間
const timing = { hostTransferMs: 30 * 1000 }; // 房主斷線後自動轉移的等待時間

// Socket.io 連線狀態恢復：短暫斷線（切網路、進電梯、App 切背景）在時限內接回時，
// 伺服器還原 socket.data / 房間頻道並補送漏掉的廣播。new Server() 時傳入。
// 本模組沒有 middleware，恢復時可略過。伺服器重啟後無法恢復，client 會走一般 room:join 重連。
const CONNECTION_STATE_RECOVERY = {
  maxDisconnectionDuration: 2 * 60 * 1000,
  skipMiddlewares: true,
};

// ── 房間頻道內的 socket ─────────────────────────────────────────
// 直接讀 adapter 的房間索引（Set<socketId>），只走這個房間的連線，不掃整個 namespace。
// 再以 socket.data.roomId 過濾一次：離房流程中 data 已清空但尚未 leave 的連線不算在內。
function socketsInRoom(namespace, roomId) {
  const ids = namespace.adapter.rooms.get(roomId);
  if (!ids) return [];
  const out = [];
  for (const id of ids) {
    const s = namespace.sockets.get(id);
    if (s && s.data?.roomId === roomId) out.push(s);
  }
  return out;
}

// ── 身分欄位的基本格式（暱稱前端上限 20 字，這裡留一點餘裕）────────
const LIMITS = { roomId: 40, playerId: 64, nickname: 24 };
const validRoomId = roomId => typeof roomId === 'string' && roomId.length > 0 && roomId.length <= LIMITS.roomId;
const validNickname = nickname => typeof nickname === 'string' && nickname.trim().length > 0 && nickname.length <= LIMITS.nickname;
function validIdentity({ roomId, nickname, playerId, secret }) {
  return validRoomId(roomId)
    && typeof playerId === 'string' && playerId.length > 0 && playerId.length <= LIMITS.playerId
    && validNickname(nickname)
    && validSecret(secret);
}

// DB 寫入不擋廣播：cache 已是真相來源，DB 只供伺服器重啟後重建
function persist(promise, label) {
  Promise.resolve(promise)
    .then(res => { if (res?.error) console.error(`[Room] ${label} DB error:`, res.error.message); })
    .catch(err => console.error(`[Room] ${label} DB error:`, err.message));
}

// 新入座的人：players 表的一列，也是快取裡的樣子
function newSeat(roomId, playerId, nickname, joinOrder) {
  const now = new Date().toISOString();
  return {
    id: playerId, room_id: roomId, nickname, is_online: true, is_ready: false,
    join_order: joinOrder, score: 0, created_at: now, updated_at: now,
  };
}

function registerRoomHandlers(namespace, db, hooks = {}) {
  // 正規化：若傳入的是 Server 實例而非 Namespace，取預設 namespace
  // Server.sockets 回傳的是 Namespace 物件；Namespace.sockets 才是 Map<socketId, Socket>
  if (!(namespace.sockets instanceof Map)) {
    namespace = namespace.sockets; // server.sockets === server.of('/')
  }

  const roomCache = new RoomCache(db, {
    idleAction: hooks.idleAction, idleMs: hooks.idleMs,
    loadSaved: hooks.loadSaved, onLoaded: (roomId, saved) => restorer.onLoaded(roomId, saved),
  });
  const restorer = createRestorer({
    roomCache, hooks, broadcast, markOffline,
    isConnected: (roomId, playerId) => socketsInRoom(namespace, roomId).some(s => s.data.playerId === playerId),
  });
  const gameSwitch = hooks.canSwitchGame ? createGameSwitch({
    server: namespace.server, appId: hooks.appId, openRoom, validRoomId, broadcast, sendError,
    getEntry: roomId => roomCache.getEntry(roomId),
  }) : null;
  const rename = hooks.canRename ? createRename({
    canRename: hooks.canRename, onRenamed: hooks.onPlayerRenamed, roomCache, validNickname, broadcast,
    save: (roomId, playerId, nickname) => persist(db.from('players')
      .update({ nickname, updated_at: new Date().toISOString() })
      .eq('id', playerId), 'rename'),
  }) : null;

  // ── 實際使用的 playerId：核對 secret 後算出來的（見 identity.js）；證明不了身分回 null ──
  function resolveId(roomId, nickname, claim, players) {
    return hooks.resolvePlayerId
      ? hooks.resolvePlayerId({ roomId, nickname, playerId: claim.playerId })
      : claimPlayerId(claim, players);
  }
  const rejectIdentity = socket => sendError(socket, EV.ERR_FORBIDDEN, '無法確認你的身分，請重新整理頁面再進房。');

  // ── 同一 playerId 在同房間是否還有「另一條」存活的連線 ──────
  function hasOtherLiveSocket(self, roomId, playerId) {
    return socketsInRoom(namespace, roomId).some(s => s !== self && s.data.playerId === playerId);
  }

  // ── 廣播給玩家 + 觀戰者 ─────────────────────────────────────
  function broadcast(roomId, event, data) {
    namespace.to(roomId).emit(event, data);
  }

  // ── 發送 room:error 給單一 socket ───────────────────────────
  function sendError(socket, code, message) {
    socket.emit(EV.ROOM_ERROR, { code, message });
  }

  // ── 建構 join-ack payload ────────────────────────────────────
  async function buildJoinAck(roomId, playerId, type) {
    const entry = await roomCache.get(roomId);
    const gameState = hooks.buildGameState ? hooks.buildGameState(roomId) : null;
    return {
      type,
      room:       entry.room,
      players:    entry.players,
      spectators: entry.spectators,
      myPlayerId: playerId,
      gameState,
    };
  }

  // ── 房主轉移（內部工具）─────────────────────────────────────
  async function transferHostToNext(roomId, excludePlayerId) {
    const players = roomCache.getPlayers(roomId);
    const nextHost = players
      .filter(p => p.id !== excludePlayerId && p.is_online)
      .sort((a, b) => a.join_order - b.join_order)[0];

    if (!nextHost) return; // 全員離線，不轉移

    roomCache.updateRoom(roomId, { host_player_id: nextHost.id });
    broadcast(roomId, EV.ROOM_HOST_CHANGED, { newHostId: nextHost.id });
    hooks.onHostChanged?.(roomId, nextHost.id);
    persist(db.from('rooms')
      .update({ host_player_id: nextHost.id, updated_at: new Date().toISOString() })
      .eq('id', roomId), 'transferHost');
    console.log(`[Room] 房間 ${roomId} 房主轉移 → ${nextHost.id} (${nextHost.nickname})`);
  }

  // ── 房主離線 → 30 秒後還沒回來就自動轉移 ──────────────────────
  // retry：時間到了還沒有別人可以接手就再等一輪（換遊戲的新房間，大家可能都還在路上）
  function scheduleHostTransfer(roomId, playerId, { retry = false } = {}) {
    const t = setTimeout(() => {
      const current = roomCache.getEntry(roomId);
      // 確認房主仍然是此玩家且仍然離線
      if (!current || current.room.host_player_id !== playerId) return;
      if (current.players.find(p => p.id === playerId)?.is_online) return;
      if (retry && !current.players.some(p => p.is_online)) return scheduleHostTransfer(roomId, playerId, { retry });
      transferHostToNext(roomId, playerId);
    }, timing.hostTransferMs);
    t.unref();
  }

  // ── 標記離線（座位保留）：斷線，或伺服器重啟後沒有在時限內回來 ──
  // is_online 為 transient 狀態，只更新記憶體，不寫 DB
  function markOffline(roomId, playerId) {
    const entry = roomCache.getEntry(roomId);
    if (!entry) return;
    roomCache.setPlayerOnline(roomId, playerId, false);

    broadcast(roomId, EV.ROOM_PLAYER_OFFLINE, { playerId });
    broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });

    // 通知遊戲邏輯（如檢查是否跳過此玩家）
    if (hooks.onPlayerLeft) hooks.onPlayerLeft(roomId, playerId, 'disconnect');
    if (entry.room.host_player_id === playerId) scheduleHostTransfer(roomId, playerId);
  }

  // ── 開房：寫入 rooms 與房主的位子，再放進快取 ────────────────
  // 人數上限由前端帶入，遊戲模組有設定 hooks.maxPlayers 時不可超過
  function capMaxPlayers(value) {
    if (!hooks.maxPlayers) return value;
    return Math.min(Math.max(1, Math.floor(Number(value)) || hooks.maxPlayers), hooks.maxPlayers);
  }
  async function insertRoom({ roomId, appId, maxPlayers, hostId }) {
    const room = { id: roomId, host_player_id: hostId, max_players: maxPlayers, app_id: appId, status: 'waiting' };
    const { error } = await db.from('rooms').insert({ ...room, updated_at: new Date().toISOString() });
    if (error) throw error;
    return room;
  }
  async function seatHost(room, nickname) {
    const { data, error } = await db.from('players')
      .upsert(newSeat(room.id, room.host_player_id, nickname, 0), { onConflict: 'id' }).select().single();
    if (error) throw error;
    roomCache.init(room.id, { room, players: [data] });
  }

  // 別款遊戲搬過來的新房間（switchGame.js）：房主的位子先留著、算離線，等他到
  async function openRoom({ roomId, host, maxPlayers = 6, people }) {
    const room = await insertRoom({ roomId, appId: hooks.appId, maxPlayers: capMaxPlayers(maxPlayers), hostId: host.id });
    await seatHost(room, host.nickname);
    roomCache.setPlayerOnline(roomId, host.id, false); // 一直沒人來的話，和一般空房一樣會封存
    hooks.onRoomOpened?.(roomId, people);
    scheduleHostTransfer(roomId, host.id, { retry: true });
  }

  // ── 入座：先同步佔位、再寫 DB ───────────────────────────────
  // 檢查人數與暱稱之後、DB 寫完之前還會有別人進來；不先佔位的話，同時加入的人都會通過檢查而超收。
  // 呼叫前的檢查到這裡之間不能有 await。
  async function takeSeat(roomId, playerId, nickname, beforeWrite) {
    const seat = newSeat(roomId, playerId, nickname, roomCache.getPlayers(roomId).length);
    roomCache.addPlayer(roomId, seat);
    try {
      await beforeWrite?.();
      const { data, error } = await db.from('players').upsert(seat, { onConflict: 'id' }).select().single();
      if (error) throw error;
      roomCache.updatePlayer(roomId, playerId, data);
      return data;
    } catch (err) {
      roomCache.removePlayer(roomId, playerId); // 沒寫成功：把位子讓出來
      broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });
      throw err;
    }
  }

  // ── 連線 ────────────────────────────────────────────────────
  namespace.on('connection', (socket) => {
    // 限流與 payload 結構檢查（同一條 socket 只裝一次，所有 room:* 與遊戲事件都會經過）
    guardSocket(socket);

    // 短暫斷線後恢復：client 不會再送 room:join，由伺服器直接接回
    if (socket.recovered) handleRecovered(socket);

    // ── 建立房間 ────────────────────────────────────────────
    socket.on(EV.ROOM_CREATE, async (payload) => {
      const { roomId, nickname, appId = '', maxPlayers = 6 } = payload;
      if (!roomId || !nickname || !payload.playerId) return;
      if (!validIdentity(payload)) {
        return sendError(socket, EV.ERR_BAD_PAYLOAD, '房號或暱稱格式不正確');
      }
      const playerId = resolveId(roomId, nickname, payload);
      if (!playerId) return rejectIdentity(socket);
      try {
        const room = await insertRoom({ roomId, appId, maxPlayers: capMaxPlayers(maxPlayers), hostId: playerId });

        // 同一條 socket 還掛在別的房間 → 先離開（否則會殘留幽靈並繼續收到舊房廣播）
        await leaveCurrentRoom(socket, roomId);
        await seatHost(room, nickname);

        socket.data = { roomId, playerId };
        socket.join(roomId);

        socket.emit(EV.ROOM_JOIN_ACK, await buildJoinAck(roomId, playerId, 'player'));

        // 通知遊戲模組：房主加入（初始化 csCache / 遊戲狀態）
        if (hooks.onPlayerJoined) {
          await hooks.onPlayerJoined(socket, roomId, playerId, false);
        }

        console.log(`[Room] 建立房間 ${roomId} by ${nickname} (app=${appId})`);

      } catch (err) {
        console.error('[Room:create]', err.message);
        // duplicate key：房主自己重試（例如上次 player 寫入失敗）→ 降級為加入；否則回報房號已存在
        if (err.message?.includes('duplicate key') || err.code === '23505') {
          const { data: existing } = await db.from('rooms')
            .select('host_player_id, status').eq('id', roomId).maybeSingle();
          if (existing && existing.status !== 'archived' && existing.host_player_id === playerId) {
            return handleJoin(socket, payload);
          }
          return sendError(socket, EV.ERR_ROOM_EXISTS, '此房號已被使用，請重新建立房間。');
        }
        sendError(socket, EV.ERR_CREATE_FAILED, '建立房間失敗：' + err.message);
      }
    });

    // ── 加入房間（含重連、觀戰）─────────────────────────────
    socket.on(EV.ROOM_JOIN, (payload) => handleJoin(socket, payload));

    // ── 觀戰者升為玩家 ──────────────────────────────────────
    socket.on(EV.ROOM_SPECTATOR_JOIN, async () => {
      const { roomId, playerId, isSpectator } = socket.data ?? {};
      if (!roomId || !playerId || !isSpectator) return;

      try {
        const entry = await roomCache.get(roomId);
        if (!entry) return;

        const spectator = entry.spectators.find(s => s.id === playerId);
        if (!spectator) return;

        // 再次確認可以加入
        if (hooks.spectatorCanUpgrade && !hooks.spectatorCanUpgrade(roomId)) {
          return sendError(socket, EV.ERR_JOIN_FAILED, '目前無法加入，請等待合適時機！');
        }
        if (entry.players.length >= entry.room.max_players) {
          return sendError(socket, EV.ERR_ROOM_FULL, '房間已滿！');
        }

        const playerRow = await takeSeat(roomId, playerId, spectator.nickname);

        roomCache.removeSpectator(roomId, playerId);
        socket.data = { roomId, playerId, isSpectator: false };

        socket.emit(EV.ROOM_JOIN_ACK, await buildJoinAck(roomId, playerId, 'player'));
        broadcast(roomId, EV.ROOM_PLAYER_JOINED, { player: playerRow });
        broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });
        broadcast(roomId, EV.ROOM_SPECTATORS_UPDATED, { spectators: roomCache.getSpectators(roomId) });

        if (hooks.onSpectatorUpgraded) {
          await hooks.onSpectatorUpgraded(socket, roomId, playerId);
        }

        console.log(`[Room] 觀戰升玩家 ${roomId}: ${spectator.nickname}`);
      } catch (err) {
        console.error('[Room:spectator-join]', err.message);
        sendError(socket, EV.ERR_JOIN_FAILED, '升級失敗：' + err.message);
      }
    });

    // ── 主動離開 ────────────────────────────────────────────
    // 客戶端需帶 ack 並等到回應再斷線：socket.io 會丟棄「斷線後才處理」的封包，
    // 若 leave 與 disconnect 背靠背送出，leave 會被吞掉、退出被誤判成掉線
    socket.on(EV.ROOM_LEAVE, async (ack) => {
      const { roomId, playerId, isSpectator } = socket.data ?? {};
      if (roomId && playerId) {
        await handlePlayerLeave(socket, roomId, playerId, isSpectator, 'leave');
      }
      if (typeof ack === 'function') ack();
    });

    // ── 踢人（房主）────────────────────────────────────────
    socket.on(EV.ROOM_KICK, async ({ targetPlayerId } = {}) => {
      const { roomId, playerId } = socket.data ?? {};
      if (!roomId || !playerId || !targetPlayerId) return;

      try {
        const entry = await roomCache.get(roomId);
        if (!entry) return;

        if (entry.room.host_player_id !== playerId) {
          return sendError(socket, EV.ERR_FORBIDDEN, '只有房主可以踢人！');
        }
        if (targetPlayerId === playerId) {
          return sendError(socket, EV.ERR_CANNOT_KICK_SELF, '不能踢自己！');
        }

        // 等待室可以自由踢人（本來就還在等人）；遊戲開始後才要留住最低人數
        const waiting = hooks.isWaiting ? hooks.isWaiting(roomId) : entry.room.status === 'waiting';
        const minPlayers = hooks.minPlayers ?? 2;
        const remaining = entry.players.filter(p => p.id !== targetPlayerId).length;
        if (!waiting && remaining < minPlayers) {
          return sendError(socket, EV.ERR_KICK_BELOW_MIN,
            `踢出後只剩 ${remaining} 人，本遊戲至少需要 ${minPlayers} 人！`);
        }

        // 同一人可能開了多個分頁：本房間內他的每條連線都要踢
        for (const targetSocket of socketsInRoom(namespace, roomId)) {
          if (targetSocket.data.playerId !== targetPlayerId) continue;
          targetSocket.emit(EV.ROOM_KICKED, { reason: '你被房主踢出了房間' });
          targetSocket.leave(roomId);
          targetSocket.data = {};
        }

        roomCache.removePlayer(roomId, targetPlayerId);
        try {
          await db.from('players').delete().eq('id', targetPlayerId).eq('room_id', roomId);
        } catch {}

        broadcast(roomId, EV.ROOM_PLAYER_LEFT, { playerId: targetPlayerId, reason: 'kick' });
        broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });

        if (hooks.onPlayerLeft) {
          hooks.onPlayerLeft(roomId, targetPlayerId, 'kick');
        }

        console.log(`[Room] 踢人 ${roomId}: ${targetPlayerId}`);
      } catch (err) {
        console.error('[Room:kick]', err.message);
      }
    });

    // ── 房主主動轉移 ────────────────────────────────────────
    socket.on(EV.ROOM_TRANSFER_HOST, async ({ targetPlayerId } = {}) => {
      const { roomId, playerId } = socket.data ?? {};
      if (!roomId || !playerId || !targetPlayerId) return;

      try {
        const entry = await roomCache.get(roomId);
        if (!entry) return;
        if (entry.room.host_player_id !== playerId) {
          return sendError(socket, EV.ERR_FORBIDDEN, '只有房主可以轉移房主！');
        }
        const target = entry.players.find(p => p.id === targetPlayerId);
        if (!target) return sendError(socket, EV.ERR_ROOM_NOT_FOUND, '找不到目標玩家！');

        roomCache.updateRoom(roomId, { host_player_id: targetPlayerId });
        broadcast(roomId, EV.ROOM_HOST_CHANGED, { newHostId: targetPlayerId });
        hooks.onHostChanged?.(roomId, targetPlayerId);
        persist(db.from('rooms')
          .update({ host_player_id: targetPlayerId, updated_at: new Date().toISOString() })
          .eq('id', roomId), 'transfer-host');
        console.log(`[Room] 主動轉移房主 ${roomId}: ${targetPlayerId}`);
      } catch (err) {
        console.error('[Room:transfer-host]', err.message);
      }
    });

    // ── 換個遊戲（房主）：全房搬到另一款遊戲的新房間 ────────────
    if (gameSwitch) socket.on(EV.ROOM_SWITCH_GAME, payload => gameSwitch.switchGame(socket, payload));

    // ── 改名：只能改自己的 ───────────────────────────────────
    if (rename) socket.on(EV.ROOM_RENAME, (payload, ack) => rename(socket, payload, ack));

    // ── 切換準備狀態 ────────────────────────────────────────
    socket.on(EV.ROOM_READY, async ({ ready } = {}) => {
      const { roomId, playerId } = socket.data ?? {};
      if (!roomId || !playerId) return;
      roomCache.updatePlayer(roomId, playerId, { is_ready: !!ready });
      broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });
      persist(db.from('players')
        .update({ is_ready: !!ready, updated_at: new Date().toISOString() })
        .eq('id', playerId), 'ready');
    });

    // ── 斷線處理 ────────────────────────────────────────────
    socket.on('disconnect', async () => {
      const { roomId, playerId, isSpectator } = socket.data ?? {};
      if (!playerId) return;

      // 同一個人已用別條連線接手（重連 / 開了第二個分頁）→ 舊連線晚到的
      // disconnect 不能把他標成離線，也不能觸發房主轉移
      if (roomId && hasOtherLiveSocket(socket, roomId, playerId)) return;

      try {
        if (!roomId) return;
        const entry = await roomCache.get(roomId);
        if (!entry) return;

        if (isSpectator) {
          // 觀戰者直接移除
          roomCache.removeSpectator(roomId, playerId);
          broadcast(roomId, EV.ROOM_SPECTATORS_UPDATED, { spectators: roomCache.getSpectators(roomId) });
          return;
        }

        // 正式玩家：標記離線（不移除）
        markOffline(roomId, playerId);
        console.log(`[Room] 斷線 ${roomId}: ${playerId}`);
      } catch (err) {
        console.error('[Room:disconnect]', err.message);
      }
    });
  });

  // ── 加入房間（含重連、觀戰）：ROOM_JOIN 與 create 的 duplicate 降級共用 ──
  async function handleJoin(socket, claim) {
    const { roomId, nickname } = claim;
    if (!roomId || !nickname || !claim.playerId) return;
    if (!validIdentity(claim)) {
      return sendError(socket, EV.ERR_BAD_PAYLOAD, '房號或暱稱格式不正確');
    }
    // 這間房已經換成別的遊戲：告訴他新房間在哪，由前端帶過去
    const movedTo = gameSwitch?.targetOf(roomId);
    if (movedTo) return socket.emit(EV.ROOM_MOVED, movedTo);
    try {
      await restorer.adoptNewer(roomId);
      // 從 cache（或 DB 重建）取得房間
      const entry = await roomCache.get(roomId);

      if (!entry) {
        // 嘗試讀 archived
        const { data: archivedRoom } = await db.from('rooms')
          .select('status').eq('id', roomId).maybeSingle();
        const code = archivedRoom?.status === 'archived'
          ? EV.ERR_ROOM_ARCHIVED : EV.ERR_ROOM_NOT_FOUND;
        return sendError(socket, code, code === EV.ERR_ROOM_ARCHIVED
          ? '此房間已結束（逾 30 分鐘），請重新建立。'
          : '找不到這個房間！');
      }

      const { room, players, spectators } = entry;

      // 跨 app 房間隔離：若 register 時帶 appId，拒絕加入屬於其他 app 的房間
      if (hooks.appId !== undefined) {
        if ((room.app_id || '') !== (hooks.appId || '')) {
          return sendError(socket, EV.ERR_WRONG_APP,
            '此房號屬於其他遊戲，無法加入。');
        }
      }

      const playerId = resolveId(roomId, nickname, claim, players);
      if (!playerId) return rejectIdentity(socket);

      // 判斷重連 or 新玩家 or 觀戰
      const existingPlayer = players.find(p => p.id === playerId);

      if (existingPlayer) {
        // ── 重連 ──────────────────────────────────────────
        await leaveCurrentRoom(socket, roomId);

        // is_online 為 transient 狀態，只更新記憶體，不寫 DB
        roomCache.setPlayerOnline(roomId, playerId, true);

        socket.data = { roomId, playerId };
        socket.join(roomId);

        socket.emit(EV.ROOM_JOIN_ACK, await buildJoinAck(roomId, playerId, 'reconnect'));
        // 座位上的名字才算數：他可能在別的分頁改過名，這一頁帶來的還是舊的
        broadcast(roomId, EV.ROOM_PLAYER_RECONNECTED, { playerId, nickname: existingPlayer.nickname });
        broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });

        // 補發遊戲狀態
        if (hooks.onPlayerJoined) {
          await hooks.onPlayerJoined(socket, roomId, playerId, true);
        }

        console.log(`[Room] 重連 ${roomId}: ${existingPlayer.nickname}`);

      } else {
        // 暱稱重複檢查
        const nickTaken = players.some(p => p.nickname === nickname);
        if (nickTaken) {
          return sendError(socket, EV.ERR_NICKNAME_TAKEN, '此暱稱已被使用，請換一個！');
        }

        // 判斷能否加入為玩家
        const canJoin = hooks.canJoinAsPlayer
          ? hooks.canJoinAsPlayer(roomId)
          : (room.status === 'waiting');

        if (!canJoin) {
          // ── 觀戰 ────────────────────────────────────────
          await leaveCurrentRoom(socket, roomId);
          roomCache.addSpectator(roomId, { id: playerId, nickname });
          socket.data = { roomId, playerId, isSpectator: true, nickname }; // nickname：恢復連線時重建觀戰者
          socket.join(roomId);

          socket.emit(EV.ROOM_JOIN_ACK, await buildJoinAck(roomId, playerId, 'spectator'));
          broadcast(roomId, EV.ROOM_SPECTATOR_JOINED, { spectator: { id: playerId, nickname } });
          broadcast(roomId, EV.ROOM_SPECTATORS_UPDATED, { spectators: roomCache.getSpectators(roomId) });

          // 檢查是否已可立即升為玩家
          if (hooks.spectatorCanUpgrade && hooks.spectatorCanUpgrade(roomId)) {
            socket.emit(EV.ROOM_SPECTATOR_CAN_JOIN);
          }

          console.log(`[Room] 觀戰 ${roomId}: ${nickname}`);
          return;
        }

        // ── 新玩家加入 ───────────────────────────────────
        if (players.length >= room.max_players) {
          return sendError(socket, EV.ERR_ROOM_FULL, `房間已滿（最多 ${room.max_players} 人）！`);
        }

        // 先離開舊房（必須在 upsert 之前：離開時會刪掉舊房的 players 列）
        const playerRow = await takeSeat(roomId, playerId, nickname, () => leaveCurrentRoom(socket, roomId));

        socket.data = { roomId, playerId };
        socket.join(roomId);

        socket.emit(EV.ROOM_JOIN_ACK, await buildJoinAck(roomId, playerId, 'player'));
        socket.to(roomId).emit(EV.ROOM_PLAYER_JOINED, { player: playerRow });
        broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });

        if (hooks.onPlayerJoined) {
          await hooks.onPlayerJoined(socket, roomId, playerId, false);
        }

        console.log(`[Room] 加入 ${roomId}: ${nickname}`);
      }

    } catch (err) {
      console.error('[Room:join]', err.message);
      sendError(socket, EV.ERR_JOIN_FAILED, '加入房間失敗：' + err.message);
    }
  }

  // ── 連線狀態恢復：與 room:join 重連相同的效果，但不必等 client 重送 ─────
  // socket.io 已還原 socket.data 與房間頻道、補送漏掉的廣播（先於此處送出），
  // 這裡再把人標回在線，並補發 join-ack 與遊戲狀態（斷線期間單獨發給他的事件不會被補送）
  async function handleRecovered(socket) {
    const { roomId, playerId, isSpectator, nickname } = socket.data ?? {};
    if (!roomId || !playerId) return;
    try {
      const entry = await roomCache.get(roomId);
      const player = entry?.players.find(p => p.id === playerId);

      // 斷線期間被踢出 / 房間已封存 → 座位已不在
      if (!entry || (!isSpectator && !player)) {
        socket.leave(roomId);
        socket.data = {};
        socket.emit(EV.ROOM_KICKED, { reason: entry ? '你已不在這個房間' : '房間已結束' });
        return;
      }

      if (isSpectator) {
        // 觀戰者斷線時已被移除 → 加回去
        roomCache.addSpectator(roomId, { id: playerId, nickname });
        socket.emit(EV.ROOM_JOIN_ACK, await buildJoinAck(roomId, playerId, 'spectator'));
        broadcast(roomId, EV.ROOM_SPECTATORS_UPDATED, { spectators: roomCache.getSpectators(roomId) });
        if (hooks.spectatorCanUpgrade && hooks.spectatorCanUpgrade(roomId)) {
          socket.emit(EV.ROOM_SPECTATOR_CAN_JOIN);
        }
        console.log(`[Room] 恢復連線（觀戰）${roomId}: ${nickname}`);
        return;
      }

      roomCache.setPlayerOnline(roomId, playerId, true);
      socket.emit(EV.ROOM_JOIN_ACK, await buildJoinAck(roomId, playerId, 'reconnect'));
      broadcast(roomId, EV.ROOM_PLAYER_RECONNECTED, { playerId, nickname: player.nickname });
      broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });

      if (hooks.onPlayerJoined) {
        await hooks.onPlayerJoined(socket, roomId, playerId, true);
      }
      console.log(`[Room] 恢復連線 ${roomId}: ${player.nickname}`);
    } catch (err) {
      console.error('[Room:recover]', err.message);
    }
  }

  // ── 內部輔助：socket 換房前先離開目前所在的房間 ───────────────
  // playerId 全站共用、同一條 socket 可能沒斷線就去建／加入另一間；
  // 不先離開的話，舊房會留下「在線」的幽靈（房主不轉移、永不封存），
  // 而且這條 socket 仍在舊房頻道，會收到舊房的廣播。
  async function leaveCurrentRoom(socket, nextRoomId) {
    const { roomId, playerId, isSpectator } = socket.data ?? {};
    if (!roomId || roomId === nextRoomId) return;
    await handlePlayerLeave(socket, roomId, playerId, isSpectator, 'leave');
    socket.leave(roomId); // 舊房 cache 已不存在時 handlePlayerLeave 會提早 return
    socket.data = {};
  }

  // ── 內部輔助：處理玩家主動離開 ─────────────────────────────
  async function handlePlayerLeave(socket, roomId, playerId, isSpectator, reason) {
    try {
      const entry = await roomCache.get(roomId);
      if (!entry) return;

      if (isSpectator) {
        roomCache.removeSpectator(roomId, playerId);
        socket.leave(roomId);
        socket.data = {};
        broadcast(roomId, EV.ROOM_SPECTATORS_UPDATED, { spectators: roomCache.getSpectators(roomId) });
        return;
      }

      const wasHost = entry.room.host_player_id === playerId;

      roomCache.removePlayer(roomId, playerId);
      try {
        await db.from('players').delete().eq('id', playerId).eq('room_id', roomId);
      } catch {}

      socket.leave(roomId);
      socket.data = {};

      broadcast(roomId, EV.ROOM_PLAYER_LEFT, { playerId, reason });
      broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });

      if (hooks.onPlayerLeft) {
        hooks.onPlayerLeft(roomId, playerId, reason);
      }

      // 房主離開 → 立即轉移
      if (wasHost) {
        await transferHostToNext(roomId, playerId);
      }

      console.log(`[Room] 離開 ${roomId}: ${playerId} (${reason})`);
    } catch (err) {
      console.error('[Room:leave]', err.message);
    }
  }

  // ── 對外暴露 cache（供遊戲邏輯讀寫）────────────────────────
  return { roomCache, broadcast, socketsInRoom: roomId => socketsInRoom(namespace, roomId), adoptNewer: restorer.adoptNewer };
}

module.exports = { registerRoomHandlers, socketsInRoom, CONNECTION_STATE_RECOVERY, timing };
