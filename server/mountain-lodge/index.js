'use strict';

// ================================================================
//  山中別館殺人事件 — 遊戲邏輯（/mountain-lodge namespace）
//
//  房間管理（建立/加入/踢人/重連/觀戰/房主轉移）全部委託給 server/room，
//  共用的推送／錯誤回報／計分／封存清理由 lib/gameNamespace 處理。
//  使用既有的 Supabase rooms / players 表：
//    - rooms.app_id = 'mountain-lodge'，max_players = 房主選的人數（3–6）
//    - players.score = 累計勝場（每局結算後勝方 +1）
//  牌桌狀態在記憶體，變動時存檔；server 重啟後接回同一局（lib/gameSnapshots.js）。
//
//  伺服器只會把玩家「有權看到的內容」推給該玩家（見 gameLogic.buildView），
//  他人角色牌在結算前永不離開伺服器。觀戰者一律不能操作。
//
//  韌性規則：
//    - 傳牌者離線（斷線 / 離開 / 被踢）→ afkSeconds 秒後自動代傳，重連即取消
//    - 遊戲中有人離開不會中止牌局，只有在線玩家少於 2 位才中止
//    - 投票有 votingSeconds 時限；投票期間可改票
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const L = require('./gameLogic');

const MIN_ACTIVE_PLAYERS = 2; // 遊戲中在線玩家低於此數就中止

function clearTimer(game) {
  if (game._timer) { clearTimeout(game._timer); game._timer = null; }
}

function clearAfk(game) {
  if (game._afkTimer) { clearTimeout(game._afkTimer); game._afkTimer = null; }
  game._afkActor = null;
  game.afkEndsAt = null;
}

function disposeGame(game) {
  clearTimer(game);
  clearAfk(game);
}

function registerNamespace(io, db) {
  const kit = createGameNamespace(io, db, {
    path: '/mountain-lodge', appId: 'mountain-lodge', prefix: 'lodge', tag: 'Lodge',
    GameError: L.GameError,
    newGame: () => ({ ...L.createLobby(), names: {}, _timer: null, _afkTimer: null, _afkActor: null }),
    disposeGame,
    snapshot: { version: 1, resume },
    viewFor: (roomId, game, socket) => L.buildView(game, socket.data.isSpectator ? null : socket.data.playerId),
  });
  const { pushState, roomPlayers, getGame, notice } = kit;

  const isOnline = (roomId, playerId) =>
    roomPlayers(roomId).find(p => p.id === playerId)?.is_online ?? false;

  const logFinish = err => console.error('[Lodge finish]', err.message);

  // ── 傳牌者離線自動代傳 ───────────────────────────────────────
  // 傳牌階段、輪到的人不在線 → 掛計時器；到期仍離線就隨機代傳。其餘情況清除。
  // 必須在 pushState 之前呼叫，讓 afkEndsAt 隨視圖一起送出。
  function syncAfk(roomId, game) {
    const waiting = game.phase === 'passing' && game.actorId && !isOnline(roomId, game.actorId);
    if (!waiting) { clearAfk(game); return; }
    if (game._afkTimer && game._afkActor === game.actorId) return; // 已在倒數
    clearAfk(game);
    game._afkActor = game.actorId;
    game.afkEndsAt = Date.now() + L.config.afkSeconds * 1000;
    game._afkTimer = setTimeout(() => runAfkAutoPlay(roomId, game), L.config.afkSeconds * 1000);
    game._afkTimer.unref();
  }

  function runAfkAutoPlay(roomId, game) {
    const actor = game._afkActor;
    game._afkTimer = null;
    if (game.phase !== 'passing' || game.actorId !== actor || isOnline(roomId, actor)) {
      syncAfk(roomId, game);
      return;
    }
    try {
      advanceAutoPlay(roomId, game);
    } catch (err) { logFinish(err); }
  }

  // 代傳一次並推進（可能進入討論）；下一位若也離線會再掛計時器
  function advanceAutoPlay(roomId, game) {
    clearAfk(game);
    const { done } = L.autoPlay(game);
    if (done) enterDiscussion(roomId, game);
    else { syncAfk(roomId, game); pushState(roomId); }
  }

  // ── 階段推進 ─────────────────────────────────────────────────
  // 有時限的階段：依 game.endsAt 排計時器，時間到進下一階段
  function armPhaseTimer(roomId, game) {
    clearTimer(game);
    const onExpire = { discussion: enterVoting, voting: endVoting, reveal: finishGame }[game.phase];
    if (!onExpire) return;
    game._timer = setTimeout(() => onExpire(roomId, game), Math.max(0, game.endsAt - Date.now()));
    game._timer.unref();
  }

  // 伺服器重啟後接回：重排計時器。傳牌階段的 endsAt 是解鎖時間，不用延長
  function resume(roomId, game) {
    if (game.phase !== 'passing') game.endsAt = kit.graceDeadline(game.endsAt);
    clearAfk(game);
    armPhaseTimer(roomId, game);
    syncAfk(roomId, game);
  }

  function enterDiscussion(roomId, game) {
    clearAfk(game);
    L.beginDiscussion(game);
    armPhaseTimer(roomId, game);
    pushState(roomId);
  }

  function enterVoting(roomId, game) {
    clearTimer(game);
    if (game.phase !== 'discussion') return;
    L.beginVoting(game);
    armPhaseTimer(roomId, game); // 時間到未投的人視為棄票，直接開票
    pushState(roomId);
    maybeFinishVoting(roomId, game);
  }

  // 投票結束：本局有律師 / 富商時先進入開票階段（固定時長，讓律師 / 富商決定是否公開），其餘直接結算
  function endVoting(roomId, game) {
    if (game.phase !== 'voting') return;
    if (!L.hasRevealPhase(game.level)) {
      finishGame(roomId, game);
      return;
    }
    L.beginReveal(game);
    armPhaseTimer(roomId, game);
    pushState(roomId);
  }

  // 結算：先推送結果，勝場寫入 DB 改為背景進行（DB 慢也不會卡住全場）
  function finishGame(roomId, game) {
    clearTimer(game);
    const detectiveActed = game.phase === 'discussion' && !!L.detectiveReveal(game);
    if (game.phase !== 'voting' && game.phase !== 'reveal' && !detectiveActed) return;
    const result = L.resolveGame(game);
    pushState(roomId);
    kit.awardScores(roomId, result.winnerIds).catch(logFinish);
  }

  // 有投票權的連線玩家都投完票 → 自動開票
  function maybeFinishVoting(roomId, game) {
    if (game.phase !== 'voting') return;
    if (L.isVotingComplete(game, id => isOnline(roomId, id))) endVoting(roomId, game);
  }

  function backToLobby(roomId, game) {
    clearTimer(game);
    clearAfk(game);
    L.resetToLobby(game);
    kit.setRoomStatus(roomId, 'waiting');
    pushState(roomId);
    kit.offerSeatToSpectators(roomId); // 觀戰者此時可以升為玩家
  }

  const inLobby = (roomId) => {
    const game = getGame(roomId);
    return !game || game.phase === 'lobby';
  };

  kit.register({
    hooks: {
      minPlayers: L.minPlayers(),
      maxPlayers: L.MAX_PLAYERS,
      // 遊戲進行中不能加入，改為觀戰
      canJoinAsPlayer: inLobby,
      spectatorCanUpgrade: inLobby,
      canRename: inLobby, // 身分要保密：遊戲中改名會混淆大家

      // room:join-ack 帶的遊戲狀態（觀戰者只會收到這份，所以直接給公開視圖）
      buildGameState(roomId) {
        const game = getGame(roomId);
        return game ? L.buildView(game, null) : null;
      },

      onPlayerJoined(socket, roomId) {
        const game = kit.ensureGame(roomId);
        syncAfk(roomId, game); // 傳牌者重連 → 取消代傳倒數
        pushState(roomId); // 新加入 / 重連的人拿到自己的視圖，其他人更新人數
      },

      onPlayerLeft(roomId, playerId, reason) {
        const game = getGame(roomId);
        if (!game) return;

        const inGame = game.phase !== 'lobby' && game.order.includes(playerId);

        if (inGame && reason !== 'disconnect') {
          // 主動離開 / 被踢：視為永久離線。牌局繼續，只有在線玩家不足才中止
          const alive = game.order.filter(id => isOnline(roomId, id));
          if (alive.length < MIN_ACTIVE_PLAYERS) {
            const name = game.names?.[playerId] ?? '有玩家';
            backToLobby(roomId, game);
            notice(roomId, `${name} 離開了房間，在線玩家不足，本局中止，回到大廳。`);
            return;
          }
        }

        // 斷線 / 離開：牌局保留。傳牌者不在就倒數代傳；投票中若剩下的人都投完則直接開票。
        syncAfk(roomId, game);
        maybeFinishVoting(roomId, game);
        // 想投票的人離線後，剩下的人可能已過半
        if (game.phase === 'discussion' && L.isMajorityReady(game, id => isOnline(roomId, id))) {
          enterVoting(roomId, game);
          return;
        }
        pushState(roomId);
      },
    },

    actions: {
      // 房主調整設定（僅大廳）
      settings: { host: '只有房主可以調整設定', run({ roomId, game }, { level, discussionSeconds }) {
        if (game.phase !== 'lobby') throw new L.GameError('BAD_PHASE', '遊戲進行中無法調整設定');
        Object.assign(game, L.normalizeSettings({
          level: level ?? game.level,
          discussionSeconds: discussionSeconds ?? game.discussionSeconds,
        }));
        pushState(roomId);
      } },

      // 開始遊戲（房主）
      start: { host: '只有房主可以開始遊戲', run({ roomId, game }) {
        L.startGame(game, roomPlayers(roomId).map(p => p.id));
        kit.setRoomStatus(roomId, 'playing');
        syncAfk(roomId, game);
        pushState(roomId);
      } },

      // 傳牌：留一張，另一張傳給指定玩家
      keep({ roomId, game, playerId }, { cardId, passTo }) {
        if (game.phase === 'passing' && game.actorId === playerId) L.assertPassUnlocked(game);
        const { done } = L.keepCard(game, playerId, cardId, passTo);
        clearAfk(game);
        if (done) enterDiscussion(roomId, game);
        else { syncAfk(roomId, game); pushState(roomId); }
      },

      // 房主代離線玩家操作（隨機決定）；離線計時器到期時會自動執行同樣的事
      autoplay: { host: '只有房主可以代為操作', run({ roomId, game }) {
        if (game.phase !== 'passing' || !game.actorId) return;
        if (isOnline(roomId, game.actorId)) {
          throw new L.GameError('ACTOR_ONLINE', '該玩家仍在線上，請等他操作');
        }
        advanceAutoPlay(roomId, game);
      } },

      // 房主提前結束討論
      'end-discussion': { host: '只有房主可以提前結束討論', run: ({ roomId, game }) => enterVoting(roomId, game) },

      // 玩家表示「想提早投票」（公開資訊）；連線玩家過半即進入投票
      'ready-to-vote'({ roomId, game, playerId }) {
        L.toggleReady(game, playerId);
        if (L.isMajorityReady(game, id => isOnline(roomId, id))) enterVoting(roomId, game);
        else pushState(roomId);
      },

      // 投票（投地點；可改票，直到所有人投完、時間到或房主強制開票）
      vote({ roomId, game, playerId }, { targetId }) {
        L.castVote(game, playerId, targetId);
        pushState(roomId);
        maybeFinishVoting(roomId, game);
      },

      // 房主強制開票（有人遲遲不投時）
      'force-result': { host: '只有房主可以強制開票', run({ roomId, game }) {
        if (game.phase === 'voting') endVoting(roomId, game);
        else finishGame(roomId, game);
      } },

      // 公開身份發動能力：討論階段偵探（需帶 targetId）/ 管家，開票階段律師 / 富商
      reveal({ roomId, game, playerId }, { targetId }) {
        L.revealAbility(game, playerId, targetId);
        if (L.detectiveReveal(game)) finishGame(roomId, game);
        else pushState(roomId);
      },

      // 管家把事前離開的 2 張牌讓所有人看
      'show-aside'({ roomId, game, playerId }) {
        L.showAside(game, playerId);
        pushState(roomId);
      },

      // 再來一局（房主）→ 回大廳
      again: { host: '只有房主可以重新開局', run({ roomId, game }) {
        if (game.phase !== 'result') return;
        backToLobby(roomId, game);
      } },
    },
  });
}

module.exports = { registerNamespace };
