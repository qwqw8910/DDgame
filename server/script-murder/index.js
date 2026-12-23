'use strict';

// ================================================================
//  劇本殺 — /script-murder namespace
//
//  房間管理全部委託給 server/room，共用推送／錯誤／計分／封存清理由 lib/gameNamespace 處理。
//  rooms.app_id = 'script-murder'，max_players = protocol.roomMaxPlayers（座位數 = 所選劇本的人數）。
//  伺服器擔任主持：依 game.endsAt 排計時器，到點或「在線玩家全員準備／投完」時自動推進。
//  劇本全文只在後端；每人看到什麼由 view.js 決定。遊戲狀態只存記憶體。
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const P = require('../protocol/script-murder.json');
const E = require('./engine');
const { buildView } = require('./view');

// 電腦玩家（單人測試用）：開發環境預設開啟；正式環境（NODE_ENV=production）預設關閉，可用 SM_DEV_BOTS=1 強制開啟
const DEV_BOTS = process.env.SM_DEV_BOTS === '1' || process.env.NODE_ENV !== 'production';
// 電腦動作的延遲倍率（整合測試設 0 加速）
const BOT_DELAY = Number(process.env.SM_BOT_DELAY ?? 1);

const pick = (arr, rng = Math.random) => arr[Math.floor(rng() * arr.length)];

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
    viewFor: (roomId, game, socket) => buildView(game, {
      viewerId: socket.data.isSpectator ? null : socket.data.playerId,
      names: game.names,
      onlineIds: kit.onlinePlayerIds(roomId),
      hostId: kit.hostOf(roomId),
      devBots: DEV_BOTS,
    }),
  });
  const { pushState, roomPlayers, getGame } = kit;

  const seatsNeeded = game => E.scriptOf(game).roles.length;

  // 大廳且座位未滿才能入座
  const seatOpen = (roomId) => {
    const game = getGame(roomId);
    if (game && game.phase !== 'lobby') return false;
    const need = game ? seatsNeeded(game) - game.lobbyBots.length : P.roomMaxPlayers;
    return roomPlayers(roomId).length < need;
  };

  // 自動推進：在線玩家全員準備（閱讀／各步驟）、全員投完（階段投票／最終投票）
  function autoAdvance(roomId, game) {
    const online = kit.onlinePlayerIds(roomId);
    const voters = [...online, ...game.bots]; // 投票要等電腦也投完；準備則只看真人
    for (let guard = 0; guard < 3; guard++) {
      const now = Date.now();
      if (game.phase === 'act' && game.step === 'poll' && E.allVoted(game, voters, game.polls[game.actIndex])) E.advance(game, now);
      else if (game.phase === 'vote' && E.allVoted(game, voters, game.votes)) E.advance(game, now);
      else if ((game.phase === 'reading' || game.phase === 'act') && E.allReady(game, online)) E.advance(game, now);
      else return;
    }
  }

  function afterChange(roomId, game) {
    autoAdvance(roomId, game);
    clearTimer(game);
    if (game.endsAt && (game.phase === 'act' || game.phase === 'vote')) {
      const gameNo = game.gameNo;
      game._timer = setTimeout(() => onTimeout(roomId, game, gameNo), Math.max(0, game.endsAt - Date.now()));
      game._timer.unref?.();
    }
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
    try { E.advance(game); } catch (err) { console.error('[ScriptMurder timeout]', err); }
    afterChange(roomId, game);
  }

  // ── 電腦玩家 ─────────────────────────────────────────────────
  // 每個步驟只排一次動作；排好的動作執行前會確認步驟沒變
  const botKey = game => `${game.gameNo}|${game.phase}|${game.actIndex}|${game.step}`;

  function driveBots(roomId, game) {
    const key = botKey(game);
    if (game._botKey === key) return;
    game._botKey = key;
    const plan = [];
    const suspectsFor = pid => E.scriptOf(game).roles.filter(r => r.suspect && r.id !== game.roleOf[pid]).map(r => r.id);

    for (const bot of game.bots) {
      if (game.phase === 'act' && game.step === 'search') {
        // 翻一張還沒人拿的卡，並公開（單人測試時才看得到內容）
        plan.push(() => {
          const avail = E.scriptOf(game).clues.filter(c => E.isSearchable(game, c) && !game.clues[c.id]);
          if (!avail.length || (game.points[bot] ?? 0) <= 0) return;
          const id = E.searchClue(game, bot, pick(avail).id);
          E.revealClue(game, bot, id);
        });
      } else if (game.phase === 'act' && game.step === 'poll') {
        plan.push(() => E.castPoll(game, bot, pick(suspectsFor(bot))));
      } else if (game.phase === 'vote') {
        plan.push(() => E.castVote(game, bot, pick(suspectsFor(bot))));
      }
    }

    plan.forEach((fn, i) => {
      const t = setTimeout(() => {
        if (getGame(roomId) !== game || botKey(game) !== key) return;
        try { fn(); } catch (err) { if (!(err instanceof E.GameError)) console.error('[ScriptMurder bot]', err); }
        afterChange(roomId, game);
      }, Math.round((800 + i * 700 + Math.random() * 800) * BOT_DELAY));
      t.unref?.();
    });
  }

  function backToLobby(roomId, game, message) {
    clearTimer(game);
    E.resetToLobby(game);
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
      buildGameState(roomId) {
        const game = getGame(roomId);
        return game ? buildView(game, { names: game.names, hostId: kit.hostOf(roomId) }) : null;
      },
      onPlayerJoined(socket, roomId) {
        const game = kit.ensureGame(roomId);
        if (game.phase === 'lobby') E.trimLobbyBots(game, roomPlayers(roomId).length);
        afterChange(roomId, game);
      },
      onSpectatorUpgraded(socket, roomId) {
        pushState(roomId);
      },
      onPlayerLeft(roomId) {
        const game = getGame(roomId);
        if (!game) return;
        // 遊戲中離線或離開都保留角色：本幕必說改由視圖公開，在線的人照樣能推進
        afterChange(roomId, game);
        if (seatOpen(roomId)) kit.offerSeatToSpectators(roomId);
      },
    },

    actions: {
      sync: { allowSpectator: true, run: ({ socket, roomId }) => kit.emitState(socket, roomId) },

      'select-script': { host: true, run({ roomId, game }, { scriptId }) {
        E.selectScript(game, scriptId);
        E.trimLobbyBots(game, roomPlayers(roomId).length);
        const need = seatsNeeded(game);
        if (roomPlayers(roomId).length > need) {
          kit.notice(roomId, `這本劇本是 ${need} 人本，目前人數超過了，請有人改成觀戰再開始。`);
        }
        pushState(roomId);
        if (seatOpen(roomId)) kit.offerSeatToSpectators(roomId);
      } },

      // 測試用電腦玩家（僅開發環境）：count 為 'fill' 補滿空位，或指定人數（0 = 全部移除）
      bots: { host: true, run({ roomId, game }, { count }) {
        if (!DEV_BOTS) throw new E.GameError('FORBIDDEN', '這個環境沒有開放電腦玩家');
        const humans = roomPlayers(roomId).length;
        const ids = E.setLobbyBots(game, count === 'fill' ? Infinity : count, humans);
        ids.forEach((id, i) => { game.names[id] = `電腦 ${i + 1}`; });
        pushState(roomId);
        if (seatOpen(roomId)) kit.offerSeatToSpectators(roomId);
      } },

      start: { host: true, run({ roomId, game }) {
        const humans = roomPlayers(roomId).map(p => p.id);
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

      'reveal-clue'({ roomId, game, playerId }, { clueId }) {
        E.revealClue(game, playerId, clueId);
        const name = game.names[playerId] ?? '有人';
        kit.notice(roomId, `${name} 公開了一張線索`);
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
