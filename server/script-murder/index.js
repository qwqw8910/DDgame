'use strict';

// ================================================================
//  劇本殺 — /script-murder namespace
//
//  房間管理全部委託給 server/room，共用推送／錯誤／計分／封存清理由 lib/gameNamespace 處理。
//  rooms.app_id = 'script-murder'，max_players = protocol.roomMaxPlayers（座位數 = 所選劇本的人數）。
//  伺服器擔任主持：依 game.endsAt 排計時器，到點或「在線玩家全員準備／投完」時自動推進。
//  劇本全文只在後端；每人看到什麼由 view.js 決定。
//  遊戲狀態在記憶體，變動時存檔；server 重啟後接回同一局（lib/gameSnapshots.js）。
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const P = require('../protocol/script-murder.json');
const E = require('./engine');
const { createBotDriver } = require('./bots');
const { buildView } = require('./view');

// 電腦玩家（單人測試用）：開發環境預設開啟；正式環境（NODE_ENV=production）預設關閉，可用 SM_DEV_BOTS=1 強制開啟
const DEV_BOTS = process.env.SM_DEV_BOTS === '1' || process.env.NODE_ENV !== 'production';

function clearTimer(game) {
  if (game._timer) { clearTimeout(game._timer); game._timer = null; }
}

function registerNamespace(io, db) {
  const kit = createGameNamespace(io, db, {
    path: '/script-murder', appId: P.appId, prefix: 'sm', tag: 'ScriptMurder',
    GameError: E.GameError,
    spectatorsCanAct: false,
    newGame: () => ({ ...E.createGame(), names: {}, _timer: null, _scored: false, _botKey: null }),
    disposeGame: clearTimer,
    snapshot: { version: 1, resume },
    viewFor: (roomId, game, socket) => buildView(game, {
      viewerId: socket.data.isSpectator ? null : socket.data.playerId,
      names: game.names,
      onlineIds: kit.onlinePlayerIds(roomId),
      hostId: kit.hostOf(roomId),
      devBots: DEV_BOTS,
    }),
  });
  const { pushState, roomPlayers, getGame } = kit;
  const driveBots = createBotDriver({ getGame, onActed: afterChange });

  const seatsNeeded = game => E.scriptOf(game).roles.length;
  // 佔座位的真人（房主當主持人時不算他）
  const seatedPlayers = (roomId, game) => E.seatedIds(game, roomPlayers(roomId).map(p => p.id));

  // 大廳且座位未滿才能入座
  const seatOpen = (roomId) => {
    const game = getGame(roomId);
    if (game && game.phase !== 'lobby') return false;
    if (!game) return roomPlayers(roomId).length < P.roomMaxPlayers;
    return seatedPlayers(roomId, game).length < seatsNeeded(game) - game.lobbyBots.length;
  };

  // 自動推進：在線玩家全員準備（閱讀／各步驟）、全員投完（階段投票／最終投票）
  function autoAdvance(roomId, game) {
    const online = kit.onlinePlayerIds(roomId);
    const voters = [...online, ...game.bots]; // 投票要等電腦也投完；準備則只看真人
    for (let guard = 0; guard < 3; guard++) {
      const now = Date.now();
      if (E.briefItem(game)) return; // 劇情與必說：房主控制（brief-next），輪到的人自己按「我說完了」見 E.setReady
      if (game.phase === 'act' && game.step === 'poll' && E.allVoted(game, voters, game.polls[game.actIndex])) E.advance(game, now);
      else if (game.phase === 'vote' && E.allVoted(game, voters, game.votes)) E.advance(game, now);
      else if ((game.phase === 'reading' || game.phase === 'act') && E.allReady(game, online)) E.advance(game, now);
      else return;
    }
  }

  function armTimer(roomId, game) {
    clearTimer(game);
    if (!game.endsAt || (game.phase !== 'act' && game.phase !== 'vote')) return;
    const gameNo = game.gameNo;
    game._timer = setTimeout(() => onTimeout(roomId, game, gameNo), Math.max(0, game.endsAt - Date.now()));
    game._timer.unref?.();
  }

  // 伺服器重啟後接回：重排計時器；電腦玩家在第一個人連回來時繼續（onPlayerJoined → afterChange）
  function resume(roomId, game) {
    game.endsAt = kit.graceDeadline(game.endsAt);
    game._botKey = null;
    armTimer(roomId, game);
  }

  function afterChange(roomId, game) {
    autoAdvance(roomId, game);
    armTimer(roomId, game);
    if (game.phase === 'reveal' && !game._scored) {
      game._scored = true;
      kit.setRoomStatus(roomId, 'waiting');
      kit.awardScores(roomId, E.winnerIds(game)).catch(err => console.error('[ScriptMurder score]', err.message));
    }
    pushState(roomId);
    if (game.bots.length) driveBots(roomId, game);
  }

  function onTimeout(roomId, game, gameNo) {
    game._timer = null;
    if (getGame(roomId) !== game || game.gameNo !== gameNo) return;
    if (!game.endsAt || Date.now() + 50 < game.endsAt) return afterChange(roomId, game); // 被延長過：重排
    try { E.tick(game); } catch (err) { console.error('[ScriptMurder timeout]', err); }
    afterChange(roomId, game);
  }

  // 大廳座位有變動（換劇本、開關主持人、換房主）：拿掉多出來的電腦，有空位就通知觀戰者
  function reseat(roomId, game) {
    E.trimLobbyBots(game, seatedPlayers(roomId, game).length);
    pushState(roomId);
    if (seatOpen(roomId)) kit.offerSeatToSpectators(roomId);
  }

  function backToLobby(roomId, game, message) {
    clearTimer(game);
    E.resetToLobby(game);
    if (game.gmId !== kit.hostOf(roomId)) E.setGm(game, null); // 這局中途換過房主：由新房主重新決定
    game._scored = false;
    game._botKey = null;
    kit.setRoomStatus(roomId, 'waiting');
    if (message) kit.notice(roomId, message);
    pushState(roomId);
    if (seatOpen(roomId)) kit.offerSeatToSpectators(roomId);
  }

  kit.register({
    hooks: {
      maxPlayers: P.roomMaxPlayers,
      minPlayers: P.minPlayers,
      canJoinAsPlayer: seatOpen,
      spectatorCanUpgrade: seatOpen,
      canRename: roomId => (getGame(roomId)?.phase ?? 'lobby') === 'lobby', // 身分要保密：遊戲中改名會混淆大家
      buildGameState(roomId) {
        const game = getGame(roomId);
        return game ? buildView(game, { names: game.names, hostId: kit.hostOf(roomId) }) : null;
      },
      onPlayerJoined(socket, roomId) {
        const game = kit.ensureGame(roomId);
        if (game.phase === 'lobby') E.trimLobbyBots(game, seatedPlayers(roomId, game).length);
        afterChange(roomId, game);
      },
      onPlayerLeft(roomId) {
        const game = getGame(roomId);
        if (!game) return;
        // 遊戲中離線或離開都保留角色：本幕必說改由視圖公開，在線的人照樣能推進
        afterChange(roomId, game);
        if (seatOpen(roomId)) kit.offerSeatToSpectators(roomId);
      },
      onHostChanged(roomId, newHostId) {
        const game = getGame(roomId);
        if (!game) return;
        if (game.phase !== 'lobby') return pushState(roomId); // 遊戲中：主持人仍是主持人，流程按鈕交給新房主
        if (game.gmId && game.gmId !== newHostId) E.setGm(game, null);
        reseat(roomId, game);
      },
    },

    actions: {
      sync: { allowSpectator: true, run: ({ socket, roomId }) => kit.emitState(socket, roomId) },

      'select-script': { host: true, run({ roomId, game }, { scriptId }) {
        E.selectScript(game, scriptId);
        const need = seatsNeeded(game);
        if (seatedPlayers(roomId, game).length > need) {
          kit.notice(roomId, `這本劇本是 ${need} 人本，目前人數超過了，請有人改成觀戰再開始。`);
        }
        reseat(roomId, game);
      } },

      // 房主當主持人：不佔座位、沒有角色，看得到全部（見 view.js 的 gm）
      'host-gm': { host: true, run({ roomId, game, playerId }, { on }) {
        E.setGm(game, on ? playerId : null);
        reseat(roomId, game);
      } },

      // 測試用電腦玩家（僅開發環境）：count 為 'fill' 補滿空位，或指定人數（0 = 全部移除）
      bots: { host: true, run({ roomId, game }, { count }) {
        if (!DEV_BOTS) throw new E.GameError('FORBIDDEN', '這個環境沒有開放電腦玩家');
        const humans = seatedPlayers(roomId, game).length;
        const ids = E.setLobbyBots(game, count === 'fill' ? Infinity : count, humans);
        ids.forEach((id, i) => { game.names[id] = `電腦 ${i + 1}`; });
        pushState(roomId);
        if (seatOpen(roomId)) kit.offerSeatToSpectators(roomId);
      } },

      start: { host: true, run({ roomId, game }) {
        const humans = seatedPlayers(roomId, game);
        const botIds = DEV_BOTS ? [...game.lobbyBots] : [];
        E.startGame(game, humans, Date.now(), Math.random, botIds);
        game._botKey = null;
        game._scored = false;
        kit.setRoomStatus(roomId, 'playing');
        afterChange(roomId, game);
      } },

      ready({ roomId, game, playerId }, { ready = true }) {
        E.setReady(game, playerId, !!ready);
        afterChange(roomId, game);
      },

      next: { host: true, run({ roomId, game }) {
        E.advance(game);
        afterChange(roomId, game);
      } },

      // 劇情與必說：房主讓目前這一項（旁白／道具／發言者）結束，換下一項
      'brief-next': { host: true, run({ roomId, game }) {
        E.nextBriefItem(game);
        afterChange(roomId, game);
      } },

      extend: { host: true, run({ roomId, game }) {
        E.extend(game);
        kit.notice(roomId, `房主延長了 ${Math.round(P.extendSec / 60)} 分鐘`);
        afterChange(roomId, game);
      } },

      search({ roomId, game, playerId }, { clueId }) {
        E.searchClue(game, playerId, clueId);
        afterChange(roomId, game);
      },

      deep({ roomId, game, playerId }, { clueId }) {
        E.deepClue(game, playerId, clueId);
        afterChange(roomId, game);
      },

      poll({ roomId, game, playerId }, { roleId }) {
        E.castPoll(game, playerId, roleId);
        afterChange(roomId, game);
      },

      vote({ roomId, game, playerId }, { roleId }) {
        E.castVote(game, playerId, roleId);
        afterChange(roomId, game);
      },

      restart: { host: true, run({ roomId, game }) {
        if (game.phase === 'lobby') throw new E.GameError('BAD_PHASE', '已經在大廳了');
        const aborted = game.phase !== 'reveal';
        backToLobby(roomId, game, aborted ? '房主中止了這一局，回到大廳。' : '');
      } },
    },
  });

  return { games: kit.games };
}

module.exports = { registerNamespace };
