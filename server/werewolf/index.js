'use strict';

// ================================================================
//  月夜村莊（狼人殺）— /werewolf namespace
//
//  房間管理（建立/加入/踢人/重連/觀戰/房主轉移）全部委託給 server/room。
//  使用既有的 Supabase rooms / players 表：
//    - rooms.app_id = 'werewolf'，max_players = 房主選的板子人數（6 / 9 / 12）
//    - players.score = 累計勝場（每局結算後勝方真人玩家 +1）
//  牌桌狀態只存記憶體；server 重啟後房間會回到大廳。
//
//  由伺服器擔任法官：每個階段的截止時間存在 game.endsAt，這裡只負責排程計時器、
//  推送各玩家專屬視圖（gameLogic.buildView），以及測試用機器人。
// ================================================================

const { registerRoomHandlers } = require('../room');
const EV = require('../room/events');
const L = require('./gameLogic');

const APP_ID = 'werewolf';
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;

// 測試機器人：開發環境預設開啟；正式環境（NODE_ENV=production）預設關閉，可用 WW_DEV_BOTS=1 強制開啟
const DEV_BOTS = process.env.WW_DEV_BOTS === '1' || process.env.NODE_ENV !== 'production';

// 每個房間一份牌桌狀態
const games = {};

function getGame(roomId) { return games[roomId] ?? null; }

function ensureGame(roomId) {
  if (!games[roomId]) games[roomId] = { ...L.createLobby(), _timer: null, _botKey: null, _scored: false };
  return games[roomId];
}

function clearTimer(game) {
  if (game._timer) { clearTimeout(game._timer); game._timer = null; }
}

const pick = (arr, rng = Math.random) => arr[Math.floor(rng() * arr.length)];

function registerNamespace(io, db) {
  const ns = io.of('/werewolf');
  let _roomCache = null;
  let _broadcast = null;

  // ── 工具 ─────────────────────────────────────────────────────
  const roomPlayers = roomId => _roomCache?.getEntry(roomId)?.players ?? [];
  const isHost = (roomId, playerId) =>
    _roomCache?.getEntry(roomId)?.room?.host_player_id === playerId;

  function socketsInRoom(roomId) {
    return Array.from(ns.sockets.values()).filter(s => s.data?.roomId === roomId);
  }

  const viewFor = (game, playerId) => ({ ...L.buildView(game, playerId), devBots: DEV_BOTS });

  // 每位連線者各自收到自己的視圖（觀戰者只有公開資訊）
  function pushState(roomId) {
    const game = getGame(roomId);
    if (!game) return;
    for (const s of socketsInRoom(roomId)) {
      s.emit('ww:state', viewFor(game, s.data.isSpectator ? null : s.data.playerId));
    }
  }

  function notice(roomId, message) {
    ns.to(roomId).emit('ww:notice', { message });
  }

  function fail(socket, err) {
    if (err instanceof L.GameError) {
      socket.emit('ww:error', { code: err.code, message: err.message });
    } else {
      console.error('[Werewolf]', err);
      socket.emit('ww:error', { code: 'INTERNAL', message: '伺服器發生錯誤' });
    }
  }

  // 結算：勝方真人玩家 players.score +1（記憶體 + DB）
  async function awardScores(roomId, winnerIds) {
    for (const id of winnerIds) {
      const p = roomPlayers(roomId).find(x => x.id === id);
      if (!p) continue;
      const score = (p.score ?? 0) + 1;
      _roomCache.updatePlayer(roomId, id, { score });
      try {
        await db.from('players')
          .update({ score, updated_at: new Date().toISOString() }).eq('id', id);
      } catch (err) {
        console.error('[Werewolf] score update:', err.message);
      }
    }
    _broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: _roomCache.getPlayers(roomId) });
  }

  // ── 狀態變動後的共同收尾：重排計時器 → 推送 → 計分 → 機器人 ───────
  function afterChange(roomId, game) {
    clearTimer(game);
    if (game.endsAt && game.phase !== 'lobby' && game.phase !== 'finished') {
      const delay = Math.max(0, game.endsAt - Date.now());
      game._timer = setTimeout(() => onTimeout(roomId, game), delay);
      game._timer.unref();
    }
    if (game.phase === 'finished' && !game._scored) {
      game._scored = true;
      _roomCache.updateRoom(roomId, { status: 'waiting' });
      awardScores(roomId, game.winnerIds).catch(err => console.error('[Werewolf score]', err.message));
    }
    pushState(roomId);
    if (DEV_BOTS) driveBots(roomId, game);
  }

  function onTimeout(roomId, game) {
    game._timer = null;
    if (getGame(roomId) !== game) return;
    if (game.phase === 'lobby' || game.phase === 'finished') return;
    try {
      L.advance(game);
    } catch (err) {
      console.error('[Werewolf timeout]', err);
    }
    afterChange(roomId, game);
  }

  function backToLobby(roomId, game) {
    clearTimer(game);
    L.resetToLobby(game);
    game._scored = false;
    game._botKey = null;
    _roomCache.updateRoom(roomId, { status: 'waiting' });
    pushState(roomId);
    for (const s of socketsInRoom(roomId)) {
      if (s.data.isSpectator) s.emit(EV.ROOM_SPECTATOR_CAN_JOIN);
    }
  }

  // ── 測試機器人 ───────────────────────────────────────────────
  function botKey(game) {
    return [game.gameNo, game.phase, game.round, game.night?.idx, game.speak?.kind, game.speak?.idx,
      game.vote?.round, game.actorId, game.queue.length].join('|');
  }

  function driveBots(roomId, game) {
    if (game.phase === 'lobby' || game.phase === 'finished') { game._botKey = null; return; }
    const key = botKey(game);
    if (game._botKey === key) return;
    game._botKey = key;

    const bots = game.seats.filter(s => s.bot && s.alive && !s.left);
    const alive = L.aliveSeats(game);
    const plan = [];
    const others = id => alive.filter(s => s.id !== id);

    if (game.phase === 'night') {
      const cur = L.currentStep(game);
      for (const b of bots.filter(x => x.role === cur.role)) {
        if (cur.step === 'guard') {
          const opts = alive.filter(s => s.id !== game.lastGuard);
          plan.push(() => L.nightAct(game, b.id, { target: pick(opts).id }));
        } else if (cur.step === 'wolves') {
          const opts = alive.filter(s => s.role !== 'wolf');
          if (opts.length) plan.push(() => L.nightAct(game, b.id, { target: pick(opts).id }));
        } else if (cur.step === 'witch') {
          plan.push(() => {
            const n = game.night;
            if (n.wolfTarget && game.witch.antidote && Math.random() < 0.6
              && !(n.wolfTarget === b.id && game.round > L.config.witchSelfSaveRound)) {
              L.nightAct(game, b.id, { save: true });
            } else L.nightAct(game, b.id, { skip: true });
          });
        } else if (cur.step === 'seer') {
          plan.push(() => L.nightAct(game, b.id, { target: pick(others(b.id)).id }));
        }
      }
    } else if (game.phase === 'speak' || game.phase === 'pk') {
      const cur = L.seatOf(game, L.currentSpeakerId(game));
      if (cur?.bot) plan.push(() => L.endSpeech(game, cur.id));
    } else if (game.phase === 'vote') {
      const v = game.vote;
      for (const id of L.voterIds(game)) {
        const b = L.seatOf(game, id);
        if (!b?.bot) continue;
        plan.push(() => {
          const pool = (v.candidates ? alive.filter(s => v.candidates.includes(s.id)) : others(b.id));
          if (!pool.length || Math.random() < 0.15) L.castVote(game, b.id, 'abstain');
          else L.castVote(game, b.id, pick(pool).id);
        });
      }
    } else if (game.phase === 'lastwords') {
      const a = L.seatOf(game, game.actorId);
      if (a?.bot) plan.push(() => L.endLastWords(game, a.id));
    } else if (game.phase === 'hunter') {
      const a = L.seatOf(game, game.actorId);
      if (a?.bot) {
        plan.push(() => {
          const pool = others(a.id);
          L.hunterShoot(game, a.id, pool.length && Math.random() < 0.5 ? pick(pool).id : null);
        });
      }
    }

    plan.forEach((fn, i) => {
      const t = setTimeout(() => {
        if (getGame(roomId) !== game || botKey(game) !== key) return;
        try { fn(); } catch (err) { if (!(err instanceof L.GameError)) console.error('[Werewolf bot]', err); }
        afterChange(roomId, game);
      }, Math.round((700 + i * 150 + Math.floor(Math.random() * 1200)) * Math.min(1, L.config.timeScale)));
      t.unref();
    });
  }

  // ── 房間 Hooks ───────────────────────────────────────────────
  const hooks = {
    appId:      APP_ID,
    minPlayers: L.MIN_PLAYERS,

    // 遊戲進行中不能加入，改為觀戰
    canJoinAsPlayer(roomId) {
      const game = getGame(roomId);
      return !game || game.phase === 'lobby';
    },

    spectatorCanUpgrade(roomId) {
      const game = getGame(roomId);
      return !game || game.phase === 'lobby';
    },

    // room:join-ack 帶的遊戲狀態（觀戰者只會收到這份，所以直接給公開視圖）
    buildGameState(roomId) {
      const game = getGame(roomId);
      return game ? viewFor(game, null) : null;
    },

    async onPlayerJoined(socket, roomId) {
      ensureGame(roomId);
      pushState(roomId); // 新加入 / 重連的人拿到自己的視圖，其他人更新人數
    },

    onSpectatorUpgraded(socket, roomId) {
      pushState(roomId);
    },

    onPlayerLeft(roomId, playerId, reason) {
      const game = getGame(roomId);
      if (!game) return;

      if (reason === 'disconnect') {
        // 斷線：座位保留，逾時行動視為放棄；重連後補發視圖
        pushState(roomId);
        return;
      }

      // 主動離開 / 被踢：座位視為出局，整局繼續（一局很長，中止代價大）
      if (game.phase !== 'lobby' && game.seats.some(s => s.id === playerId)) {
        try { L.playerLeft(game, playerId); } catch (err) { console.error('[Werewolf left]', err); }
        const humansLeft = game.seats.some(s => !s.bot && !s.left);
        if (!humansLeft) { backToLobby(roomId, game); return; }
        afterChange(roomId, game);
      } else {
        pushState(roomId);
      }
    },
  };

  const { roomCache, broadcast } = registerRoomHandlers(ns, db, hooks);
  _roomCache = roomCache;
  _broadcast = broadcast;

  // ── 遊戲事件 ─────────────────────────────────────────────────
  ns.on('connection', (socket) => {
    // 從 socket.data 取得身份；觀戰者一律不能操作
    const ctx = (roomId) => {
      const { playerId, isSpectator } = socket.data ?? {};
      if (!roomId || !playerId || isSpectator || socket.data.roomId !== roomId) return null;
      const game = getGame(roomId);
      return game ? { playerId, game } : null;
    };

    // 重新取得最新視圖（切回前景 / 重連後）
    socket.on('ww:sync', ({ roomId } = {}) => {
      try {
        const game = getGame(roomId);
        if (!game || socket.data?.roomId !== roomId) return;
        socket.emit('ww:state', viewFor(game, socket.data.isSpectator ? null : socket.data.playerId));
      } catch (err) { fail(socket, err); }
    });

    // 房主調整設定（僅大廳）
    socket.on('ww:settings', ({ roomId, ...patch } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        if (!isHost(roomId, c.playerId)) throw new L.GameError('FORBIDDEN', '只有房主可以調整設定');
        L.setSettings(c.game, patch);
        pushState(roomId);
      } catch (err) { fail(socket, err); }
    });

    // 測試機器人（僅開發環境）
    socket.on('ww:bots', ({ roomId, size } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        if (!DEV_BOTS) throw new L.GameError('FORBIDDEN', '機器人僅限開發環境');
        if (!isHost(roomId, c.playerId)) throw new L.GameError('FORBIDDEN', '只有房主可以加入機器人');
        if (size) L.addBots(c.game, Number(size), roomPlayers(roomId).length);
        else L.removeBots(c.game);
        pushState(roomId);
      } catch (err) { fail(socket, err); }
    });

    // 開始遊戲（房主）
    socket.on('ww:start', ({ roomId } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        if (!isHost(roomId, c.playerId)) throw new L.GameError('FORBIDDEN', '只有房主可以開始遊戲');
        const humans = roomPlayers(roomId).map(p => ({ id: p.id, nickname: p.nickname }));
        L.startGame(c.game, humans);
        c.game._scored = false;
        c.game._botKey = null;
        _roomCache.updateRoom(roomId, { status: 'playing' });
        afterChange(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });

    // 看完身份牌
    socket.on('ww:confirm-role', ({ roomId } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.confirmRole(c.game, c.playerId);
        afterChange(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });

    // 搗亂者：發牌階段指定對象與台詞
    socket.on('ww:set-prank', ({ roomId, targetId, text } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.setPrank(c.game, c.playerId, { targetId, text });
        afterChange(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });

    // 夜晚行動（守衛 / 狼人提名 / 女巫 / 預言家）
    socket.on('ww:night-act', ({ roomId, target, save, poison, skip } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.nightAct(c.game, c.playerId, { target, save, poison, skip });
        pushState(roomId);
      } catch (err) { fail(socket, err); }
    });

    // 夜間預測小遊戲：只回給本人，不廣播（避免從封包得知誰在預測）
    socket.on('ww:guess', ({ roomId, target } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.nightGuess(c.game, c.playerId, target ?? null);
        socket.emit('ww:state', viewFor(c.game, c.playerId));
      } catch (err) { fail(socket, err); }
    });

    // 搗亂者判定「他說了」（純記錄）；只回給本人
    socket.on('ww:prank-confirm', ({ roomId, undo } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.prankConfirm(c.game, c.playerId, !!undo);
        socket.emit('ww:state', viewFor(c.game, c.playerId));
      } catch (err) { fail(socket, err); }
    });

    // 狼人夜間頻道
    socket.on('ww:wolf-chat', ({ roomId, text } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.wolfChat(c.game, c.playerId, text);
        pushState(roomId);
      } catch (err) { fail(socket, err); }
    });

    // 發言者提早結束
    socket.on('ww:speak-end', ({ roomId } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.endSpeech(c.game, c.playerId);
        afterChange(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });

    socket.on('ww:lastwords-end', ({ roomId } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.endLastWords(c.game, c.playerId);
        afterChange(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });

    socket.on('ww:hunter-shoot', ({ roomId, target } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.hunterShoot(c.game, c.playerId, target ?? null);
        afterChange(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });

    // 投票（可改票，直到所有人投完或時間到）
    socket.on('ww:vote', ({ roomId, target } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        L.castVote(c.game, c.playerId, target ?? 'abstain');
        afterChange(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });

    // 再來一局（房主）→ 回大廳
    socket.on('ww:again', ({ roomId } = {}) => {
      try {
        const c = ctx(roomId); if (!c) return;
        if (!isHost(roomId, c.playerId)) throw new L.GameError('FORBIDDEN', '只有房主可以重新開局');
        if (c.game.phase !== 'finished') return;
        backToLobby(roomId, c.game);
      } catch (err) { fail(socket, err); }
    });
  });

  // 房間被 RoomCache 封存後，釋放對應的牌桌狀態與計時器
  const sweep = setInterval(() => {
    for (const roomId of Object.keys(games)) {
      if (_roomCache.getEntry(roomId)) continue;
      clearTimer(games[roomId]);
      delete games[roomId];
    }
  }, SWEEP_INTERVAL_MS);
  sweep.unref();

  console.log('[Werewolf] /werewolf namespace registered (RoomModule enabled)');
}

module.exports = { registerNamespace };
