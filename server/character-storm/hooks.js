'use strict';

// 默契字囊團 — 房間模組的 hooks：入座、重連補發、離開與斷線

const S = require('./state');
const { remainingMs, emitTimer, clearOfflineSkip } = require('./timer');
const { MIN_PLAYERS, THEME_ALL, config } = require('./config');

function createHooks(kit, roster, rounds, typing) {
  const { ns } = kit;
  const newPlayer = (id, nickname, socketId) => ({ id, nickname, socketId, role: null, quota: null });

  // 遊戲狀態尚未建立（剛建房，或伺服器重啟）→ 用房間目前的玩家初始化
  function initGame(roomId, socket, playerId) {
    const entry = kit.entryOf(roomId);
    if (!entry) return;
    const game = kit.ensureGame(roomId);
    game.themePreference = entry.room.options?.themePreference ?? THEME_ALL;
    game.players = entry.players.map((p) => {
      const sock = p.id === playerId ? socket : [...ns.sockets.values()].find(s => s.data?.playerId === p.id);
      return newPlayer(p.id, p.nickname, sock?.id ?? null);
    });
  }

  // 重連：補發角色、題目、上一階段結果與倒數
  function resend(socket, game, player) {
    const phase = game.roundPhase;
    if (phase === 'pool-exhausted') socket.emit('cs:pool-exhausted', {});
    if (player.role) roster.emitRole(socket, player);

    if (S.HINT_PHASES.includes(phase) && player.role !== 'guesser' && game.currentWord) {
      socket.emit('cs:word-revealed', S.wordPayload(game));
    }
    if (S.ANSWER_PHASES.includes(phase) && game.cachedRound1Result) {
      socket.emit('cs:round1-result', S.buildResultPayload(game.cachedRound1Result, player));
    }
    if (phase === 'round2-result' && game.cachedRound2Result) {
      socket.emit('cs:round2-result', S.buildResultPayload(game.cachedRound2Result, player));
    }
    // 以下兩項必須在 round*-result 之後：前端收到結果會重置倒數與猜題草稿
    if (S.ANSWER_PHASES.includes(phase) && player.role !== 'guesser') typing.send(socket, game);
    if (game.timerEndsAt) emitTimer(socket, game);
    if (S.HINT_PHASES.includes(phase)) {
      socket.emit('cs:hint-progress', { submittedIds: Object.keys(S.hintRecordOf(game)) });
    }
  }

  // 猜題者斷線：給重連寬限，逾時仍離線就直接跳過本題，不讓全房等滿計時
  function skipIfStillOffline(roomId, game, playerId) {
    clearOfflineSkip(game);
    const turn = game.roundNumber;
    game._guesserOfflineHandle = setTimeout(() => {
      game._guesserOfflineHandle = null;
      if (game.roundNumber !== turn || !S.ACTIVE_PHASES.includes(game.roundPhase)) return;
      if (S.getCurrentGuesser(game)?.id !== playerId || roster.isOnline(roomId, playerId)) return;
      rounds.abortTurn(roomId, game);
    }, config.guesserOfflineMs);
  }

  return {
    minPlayers: MIN_PLAYERS,

    // 這款的進度只記在 game.status，不會更新 room.status
    isWaiting: (roomId) => (kit.getGame(roomId)?.status ?? 'waiting') === 'waiting',
    canJoinAsPlayer:     roomId => S.seatOpen(kit.getGame(roomId)),
    spectatorCanUpgrade: roomId => S.seatOpen(kit.getGame(roomId)),

    buildGameState(roomId) {
      const game = kit.getGame(roomId);
      if (!game) return null;
      return {
        status:              game.status,
        roundPhase:          game.roundPhase,
        roundNumber:         game.roundNumber,
        currentGuesserIndex: game.currentGuesserIndex,
        themePreference:     game.themePreference,
        timerRemaining:      Math.ceil(remainingMs(game) / 1000),
        players:             roster.playerList(roomId, game),
      };
    },

    onPlayerJoined(socket, roomId, playerId, isReconnect) {
      const game = kit.getGame(roomId);
      if (!game) return initGame(roomId, socket, playerId); // 新的一局不需補發遊戲狀態

      let player = S.findPlayer(game, playerId);
      if (player) {
        player.socketId = socket.id;
      } else {
        const nickname = kit.roomPlayers(roomId).find(p => p.id === playerId)?.nickname ?? '';
        player = newPlayer(playerId, nickname, socket.id);
        game.players.push(player);
      }
      if (!isReconnect) return;

      // 猜題者及時回來 → 取消「斷線跳過本題」
      if (S.getCurrentGuesser(game)?.id === playerId) clearOfflineSkip(game);
      resend(socket, game, player);
    },

    onSpectatorUpgraded(socket, roomId, playerId) {
      const game = kit.getGame(roomId);
      if (game && !S.findPlayer(game, playerId)) game.players.push(newPlayer(playerId, '', socket.id));
    },

    onPlayerRenamed(roomId, playerId, nickname) {
      const game = kit.getGame(roomId);
      const player = game && S.findPlayer(game, playerId);
      if (player) player.nickname = nickname;
    },

    // 房主轉移由統一房間模組處理
    onPlayerLeft(roomId, playerId, reason) {
      const game = kit.getGame(roomId);
      const player = game && S.findPlayer(game, playerId);
      if (!player) return;
      const wasGuessing = player.role === 'guesser' && S.ACTIVE_PHASES.includes(game.roundPhase);

      if (reason === 'disconnect') {
        player.socketId = null;
        if (wasGuessing) skipIfStillOffline(roomId, game, playerId);
      } else {
        const isCurrent = S.getCurrentGuesser(game)?.id === playerId;
        S.removePlayer(game, playerId);
        if (wasGuessing && isCurrent) return rounds.abortTurn(roomId, game);
      }

      // 若在提示輸入中且剩餘在線提示者全已送出 → 提前結束倒數
      if (S.HINT_PHASES.includes(game.roundPhase) && roster.onlineProviders(roomId, game).length > 0) {
        rounds.endHintsIfDone(roomId, game);
      }
    },
  };
}

module.exports = { createHooks };
