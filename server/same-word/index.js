'use strict';

// ================================================================
//  同詞相遇 — 事件轉接（/same-word namespace）
//
//  房間管理（建立/加入/踢人/重連/觀戰/房主轉移）全部委託給 server/room，
//  共用的推送／錯誤回報／封存清理由 lib/gameNamespace 處理。
//  rooms.app_id = 'same-word'，max_players = 2–12。
//  規則全在 gameLogic.js（純函式）；本檔只負責：事件 → gameLogic、計時器、每人專屬視圖推送。
//  遊戲狀態在記憶體，變動時存檔；server 重啟後接回同一局（lib/gameSnapshots.js）。
//
//  房間模組不保存建房 options，所以遊戲設定（計時、題目輪數…）由房主在大廳用 sw:set-options 設定。
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const L = require('./gameLogic');
const PROMPTS = require('./prompts');
const RELAY_THEMES = require('./relayThemes');

const ERROR_NOTICE = '遊戲發生錯誤，回到大廳。';

function clearTimers(game) {
  if (game._timer) { clearTimeout(game._timer); game._timer = null; }
}

// 計時器等不可序列化的欄位不放進遊戲狀態本體
function stripInternal(game) {
  const { _timer, ...rest } = game;
  return rest;
}

function registerNamespace(io, db) {
  const kit = createGameNamespace(io, db, {
    path: '/same-word', appId: 'same-word', prefix: 'sw', tag: 'SameWord',
    GameError: L.GameError,
    spectatorsCanAct: true, // gameLogic 自己檢查是否為本局玩家
    newGame: () => ({ ...L.createGame(), names: {}, _timer: null }),
    disposeGame: clearTimers,
    snapshot: { version: 1, resume },
    viewFor(roomId, game, socket) {
      const view = L.buildView(stripInternal(game), socket.data.playerId);
      view.names = game.names;
      view.hostId = kit.hostOf(roomId);
      view.online = Object.fromEntries(game.activeIds.map(id => [id, kit.isConnected(roomId, id)]));
      return view;
    },
  });
  const { pushState, roomPlayers, getGame, notice } = kit;

  // ── 計時 ─────────────────────────────────────────────────────
  // 書寫倒數：到時間由伺服器揭曉
  function scheduleWriting(roomId, game) {
    clearTimers(game);
    game._timer = setTimeout(() => {
      game._timer = null;
      if (getGame(roomId) !== game || game.phase !== 'writing') return;
      // setTimeout 可能比 roundEndsAt 早幾毫秒觸發，揭曉時間至少算到截止點
      settle(roomId, game, game.roundEndsAt);
    }, Math.max(0, game.roundEndsAt - Date.now()));
    game._timer.unref?.();
  }

  // notBefore 只有倒數到期時要帶；全員提早送出就以當下起算揭曉停留時間
  function settle(roomId, game, notBefore = 0) {
    clearTimers(game);
    try {
      L.settleRound(game, { now: Math.max(Date.now(), notBefore) });
    } catch (err) {
      console.error('[SameWord settle]', err);
      return backToLobby(roomId, game, ERROR_NOTICE);
    }
    // 揭曉後倒數自動前進；房主也可按「下一輪」提前跳過
    scheduleAutoNext(roomId, game);
    pushState(roomId);
  }

  function scheduleAutoNext(roomId, game) {
    clearTimers(game);
    game._timer = setTimeout(() => {
      game._timer = null;
      if (getGame(roomId) !== game || game.phase !== 'revealed') return;
      advance(roomId, game);
    }, Math.max(0, game.autoNextAt - Date.now()));
    game._timer.unref?.();
  }

  // 接句：每一棒倒數（含網路寬限），時間到記成卡住並換下一位
  function scheduleTurn(roomId, game) {
    clearTimers(game);
    if (game.phase === 'voting') return scheduleVoting(roomId, game);
    if (game.phase !== 'relay') return;
    // 輪到的人斷線：這一棒只等一小段，不讓大家乾等（重連不會把時間加回來）
    const writerId = L.relayWriter(game);
    if (writerId && !kit.isConnected(roomId, writerId)) L.shortenTurn(game, Date.now(), L.OFFLINE_TURN_MS);
    game._timer = setTimeout(() => {
      game._timer = null;
      if (getGame(roomId) !== game || game.phase !== 'relay') return;
      try {
        L.timeoutTurn(game, { now: Math.max(Date.now(), game.relay.turnEndsAt + L.TURN_GRACE_MS) });
      } catch (err) {
        console.error('[SameWord relay]', err);
        return backToLobby(roomId, game, ERROR_NOTICE);
      }
      scheduleTurn(roomId, game);
      pushState(roomId);
    }, Math.max(0, game.relay.turnEndsAt + L.TURN_GRACE_MS - Date.now()));
    game._timer.unref?.();
  }

  // 接句：投票時間到自動公布
  function scheduleVoting(roomId, game) {
    clearTimers(game);
    game._timer = setTimeout(() => {
      game._timer = null;
      if (getGame(roomId) !== game || game.phase !== 'voting') return;
      try {
        L.endVoting(game);
      } catch (err) {
        console.error('[SameWord voting]', err);
        return backToLobby(roomId, game, ERROR_NOTICE);
      }
      pushState(roomId);
    }, Math.max(0, game.relay.voteEndsAt - Date.now()));
    game._timer.unref?.();
  }

  // 伺服器重啟後接回：截止時間順延，再重排目前階段的計時器
  function resume(roomId, game) {
    game.roundEndsAt = kit.graceDeadline(game.roundEndsAt);
    game.autoNextAt = kit.graceDeadline(game.autoNextAt);
    if (game.relay) {
      game.relay.turnEndsAt = kit.graceDeadline(game.relay.turnEndsAt);
      game.relay.voteEndsAt = kit.graceDeadline(game.relay.voteEndsAt);
    }
    if (game.phase === 'writing') scheduleWriting(roomId, game);
    else if (game.phase === 'revealed') scheduleAutoNext(roomId, game);
    else scheduleTurn(roomId, game); // 接句與投票；其他階段不排
  }

  // 書寫中有人斷線、而在線的人都送出了：倒數縮短到 OFFLINE_GRACE_MS，給斷線者短暫重連機會
  function checkOffline(roomId, game) {
    if (game.phase !== 'writing') return;
    const ids = L.participantsOf(game);
    const online = ids.filter(id => kit.isConnected(roomId, id));
    if (online.length === ids.length || !online.every(id => id in game.pending)) return;
    if (!L.shortenWriting(game, Date.now(), L.OFFLINE_GRACE_MS)) return;
    scheduleWriting(roomId, game);
    notice(roomId, '等斷線的玩家 5 秒');
  }

  function advance(roomId, game) {
    const r = L.nextRound(game, { now: Date.now() }); // 非揭曉階段會丟 BAD_PHASE，此時不動計時器
    clearTimers(game);
    if (!r.finished) scheduleWriting(roomId, game);
    pushState(roomId);
  }

  // 全員回到等待大廳（保留設定），讓新玩家加入後再開始；觀戰者可升格
  function backToLobby(roomId, game, message) {
    clearTimers(game);
    L.resetGame(game);
    kit.setRoomStatus(roomId, 'waiting');
    if (message) notice(roomId, message);
    pushState(roomId);
    kit.offerSeatToSpectators(roomId);
  }

  function handleLeft(roomId, playerId) {
    const game = getGame(roomId);
    if (!game) return;
    const r = L.leavePlayer(game, playerId, { now: Date.now() });
    if (!r.changed) return pushState(roomId);
    if (r.remaining < L.MIN_PLAYERS) return backToLobby(roomId, game, '玩家不足，本局中止，回到大廳。');
    if (r.writerChanged) scheduleTurn(roomId, game);
    if (r.allSubmitted) return settle(roomId, game);
    checkOffline(roomId, game);
    pushState(roomId);
  }

  const idle = (roomId) => {
    const game = getGame(roomId);
    return !game || game.phase === 'waiting' || game.phase === 'finished';
  };

  kit.register({
    hooks: {
      minPlayers: L.MIN_PLAYERS,
      // 遊戲進行中新加入者成為觀戰者
      canJoinAsPlayer: idle,
      spectatorCanUpgrade: idle,

      // room:join-ack 帶的遊戲狀態：公開視圖（本人視圖隨後由 sw:state 補發）
      buildGameState(roomId) {
        const game = getGame(roomId);
        return game ? L.buildView(stripInternal(game), null) : null;
      },

      onPlayerLeft(roomId, playerId, reason) {
        if (!getGame(roomId)) return;
        // 斷線：座位保留，逾時視為空白；重連後由 onPlayerJoined 補發視圖
        if (reason === 'disconnect') {
          const game = getGame(roomId);
          if (game.phase === 'relay' && L.relayWriter(game) === playerId) scheduleTurn(roomId, game); // 內含縮短這一棒
          else checkOffline(roomId, game);
          return pushState(roomId);
        }
        handleLeft(roomId, playerId);
      },
    },

    actions: {
      // 房主在大廳調整設定（房間模組不保存建房 options）
      'set-options': { host: true, run({ roomId, game }, { options }) {
        if (game.phase !== 'waiting') throw new L.GameError('BAD_PHASE', '遊戲開始後不能改設定');
        game.options = L.resolveOptions({ ...game.options, ...(options ?? {}) });
        pushState(roomId);
      } },

      start: { host: true, run({ roomId, game }) {
        L.startGame(game, roomPlayers(roomId).map(p => p.id), { now: Date.now(), prompts: PROMPTS, themes: RELAY_THEMES });
        kit.setRoomStatus(roomId, 'playing');
        if (game.phase === 'relay') scheduleTurn(roomId, game);
        else scheduleWriting(roomId, game);
        pushState(roomId);
      } },

      // 接句：輪到的人送出三個字
      segment({ roomId, game, playerId }, { text }) {
        L.submitSegment(game, playerId, text, { now: Date.now() });
        scheduleTurn(roomId, game);
        pushState(roomId);
      },

      // 接句：對某一段按讚／大便（value 為 null 收回）
      vote({ roomId, game, playerId }, { index, value }) {
        L.voteSegment(game, playerId, index, value ?? null);
        pushState(roomId);
      },

      // 接句：房主提早公布結果
      'end-voting': { host: true, run({ roomId, game }) {
        clearTimers(game);
        L.endVoting(game);
        pushState(roomId);
      } },

      submit({ roomId, game, playerId }, { word }) {
        const { allSubmitted } = L.submitWord(game, playerId, word, { now: Date.now() });
        if (allSubmitted) return settle(roomId, game);
        checkOffline(roomId, game);
        pushState(roomId);
      },

      react({ roomId, game, playerId }, { targetId, emoji }) {
        L.react(game, playerId, targetId, emoji ?? null);
        pushState(roomId);
      },

      'next-round': { host: true, run: ({ roomId, game }) => advance(roomId, game) },

      'finish-now': { host: true, run({ roomId, game }) {
        clearTimers(game);
        L.finishNow(game);
        pushState(roomId);
      } },

      // 進行中或結算後都可以重新開房（參考 cs:reset-lobby）；已在大廳則不需要
      restart: { host: true, run({ roomId, game }) {
        if (game.phase === 'waiting') throw new L.GameError('BAD_PHASE', '已經在大廳了');
        backToLobby(roomId, game, '房主重新開房，回到大廳。');
      } },
    },
  });

  return { games: kit.games }; // 供整合測試調整計時
}

module.exports = { registerNamespace };
