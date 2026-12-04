'use strict';

// ================================================================
//  山中別館殺人事件 — 遊戲邏輯（/mountain-lodge namespace）
//
//  房間管理（建立/加入/踢人/重連/觀戰/房主轉移）全部委託給 server/room，
//  共用的推送／錯誤回報／計分／封存清理由 lib/gameNamespace 處理。
//  使用既有的 Supabase rooms / players 表：
//    - rooms.app_id = 'mountain-lodge'，max_players = 房主選的人數（3–6）
//    - players.score = 累計勝場（每局結算後勝方 +1）
//  牌桌狀態只存在記憶體（與懂我再說相同）；server 重啟後房間會回到大廳。
//
//  伺服器只會把玩家「有權看到的內容」推給該玩家（見 gameLogic.buildView），
//  他人角色牌在結算前永不離開伺服器。觀戰者一律不能操作。
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const L = require('./gameLogic');

function clearTimer(game) {
  if (game._timer) { clearTimeout(game._timer); game._timer = null; }
}

function registerNamespace(io, db) {
  const kit = createGameNamespace(io, db, {
    path: '/mountain-lodge', appId: 'mountain-lodge', prefix: 'lodge', tag: 'Lodge',
    GameError: L.GameError,
    newGame: () => ({ ...L.createLobby(), _timer: null }),
    disposeGame: clearTimer,
    viewFor: (roomId, game, socket) => L.buildView(game, socket.data.isSpectator ? null : socket.data.playerId),
  });
  const { pushState, roomPlayers, getGame, notice } = kit;

  const isOnline = (roomId, playerId) =>
    roomPlayers(roomId).find(p => p.id === playerId)?.is_online ?? false;

  const logFinish = err => console.error('[Lodge finish]', err.message);

  // ── 階段推進 ─────────────────────────────────────────────────
  function enterDiscussion(roomId, game) {
    clearTimer(game);
    L.beginDiscussion(game);
    game._timer = setTimeout(() => enterVoting(roomId, game), game.discussionSeconds * 1000);
    game._timer.unref();
    pushState(roomId);
  }

  function enterVoting(roomId, game) {
    clearTimer(game);
    if (game.phase !== 'discussion') return;
    L.beginVoting(game);
    pushState(roomId);
    maybeFinishVoting(roomId, game);
  }

  // 投票結束：本局有律師 / 富商時先進入開票階段（固定時長，讓律師 / 富商決定是否公開），其餘直接結算
  function endVoting(roomId, game) {
    if (game.phase !== 'voting') return;
    if (!L.hasRevealPhase(game.level)) {
      finishGame(roomId, game).catch(logFinish);
      return;
    }
    clearTimer(game);
    L.beginReveal(game);
    game._timer = setTimeout(() => finishGame(roomId, game).catch(logFinish), L.REVEAL_SECONDS * 1000);
    game._timer.unref();
    pushState(roomId);
  }

  async function finishGame(roomId, game) {
    clearTimer(game);
    const detectiveActed = game.phase === 'discussion' && !!L.detectiveReveal(game);
    if (game.phase !== 'voting' && game.phase !== 'reveal' && !detectiveActed) return;
    const result = L.resolveGame(game);
    await kit.awardScores(roomId, result.winnerIds);
    pushState(roomId);
  }

  // 有投票權的連線玩家都投完票 → 自動開票
  function maybeFinishVoting(roomId, game) {
    if (game.phase !== 'voting') return;
    if (L.isVotingComplete(game, id => isOnline(roomId, id))) endVoting(roomId, game);
  }

  function backToLobby(roomId, game) {
    clearTimer(game);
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
      minPlayers: L.MIN_PLAYERS,
      maxPlayers: L.MAX_PLAYERS,
      // 遊戲進行中不能加入，改為觀戰
      canJoinAsPlayer: inLobby,
      spectatorCanUpgrade: inLobby,

      // room:join-ack 帶的遊戲狀態（觀戰者只會收到這份，所以直接給公開視圖）
      buildGameState(roomId) {
        const game = getGame(roomId);
        return game ? L.buildView(game, null) : null;
      },

      onPlayerJoined(socket, roomId) {
        kit.ensureGame(roomId);
        pushState(roomId); // 新加入 / 重連的人拿到自己的視圖，其他人更新人數
      },

      onSpectatorUpgraded(socket, roomId) {
        pushState(roomId);
      },

      onPlayerLeft(roomId, playerId, reason) {
        const game = getGame(roomId);
        if (!game) return;

        if (reason === 'disconnect') {
          // 斷線：牌局保留，重連後補發。投票中若剩下的人都投完則直接開票。
          maybeFinishVoting(roomId, game);
          pushState(roomId);
          return;
        }

        // 主動離開 / 被踢：牌局缺一人無法繼續 → 中止並回大廳
        if (game.phase !== 'lobby' && game.order.includes(playerId)) {
          backToLobby(roomId, game);
          notice(roomId, '有玩家離開了房間，本局已中止，回到大廳。');
        } else {
          pushState(roomId);
        }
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
        pushState(roomId);
      } },

      // 傳牌：留一張，另一張傳給指定玩家
      keep({ roomId, game, playerId }, { cardId, passTo }) {
        if (game.phase === 'passing' && game.actorId === playerId) L.assertPassUnlocked(game);
        const { done } = L.keepCard(game, playerId, cardId, passTo);
        if (done) enterDiscussion(roomId, game);
        else pushState(roomId);
      },

      // 房主代離線玩家操作（隨機決定）
      autoplay: { host: '只有房主可以代為操作', run({ roomId, game }) {
        if (game.phase !== 'passing' || !game.actorId) return;
        if (isOnline(roomId, game.actorId)) {
          throw new L.GameError('ACTOR_ONLINE', '該玩家仍在線上，請等他操作');
        }
        const { done } = L.autoPlay(game);
        if (done) enterDiscussion(roomId, game);
        else pushState(roomId);
      } },

      // 房主提前結束討論
      'end-discussion': { host: '只有房主可以提前結束討論', run: ({ roomId, game }) => enterVoting(roomId, game) },

      // 投票（投地點；可改票，直到所有人投完或房主強制開票）
      vote({ roomId, game, playerId }, { targetId }) {
        L.castVote(game, playerId, targetId);
        pushState(roomId);
        maybeFinishVoting(roomId, game);
      },

      // 房主強制開票（有人遲遲不投時）
      'force-result': { host: '只有房主可以強制開票', run({ roomId, game }) {
        if (game.phase === 'voting') endVoting(roomId, game);
        else finishGame(roomId, game).catch(logFinish);
      } },

      // 公開身份發動能力：討論階段偵探（需帶 targetId）/ 管家，開票階段律師 / 富商
      reveal({ roomId, game, playerId }, { targetId }) {
        L.revealAbility(game, playerId, targetId);
        if (L.detectiveReveal(game)) finishGame(roomId, game).catch(logFinish);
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
