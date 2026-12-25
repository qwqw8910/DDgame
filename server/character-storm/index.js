'use strict';

// ================================================================
//  默契字囊團：字元風暴 — 事件轉接（/character-storm namespace）
//
//  房間管理委託 server/room，錯誤回報與封存清理由 lib/gameNamespace 處理。
//  本檔只負責：事件 → 檢查 → 呼叫流程。
//    turns.js   開局、換人、抽題    rounds.js  兩輪提示與作答    hooks.js  入座、重連、離開
//    state.js   遊戲狀態            roster.js  在線與送事件      timer.js  倒數    store.js  資料存取
//    filterLogic.js / roleAssign.js / spy.js  規則（純函式）
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const { timing } = require('../lib/gameSnapshots');
const { GameError } = require('../lib/gameError');
const { validateHint } = require('./filterLogic');
const spyLogic = require('./spy');
const S = require('./state');
const { clearTimer, disposeTimers } = require('./timer');
const { createStore } = require('./store');
const { createRoster } = require('./roster');
const { createRounds } = require('./rounds');
const { createTurns } = require('./turns');
const { createHooks } = require('./hooks');
const { MIN_PLAYERS, ROUND2_QUOTA, MAX_SEEN_WORD_IDS, THEME_RANDOM, THEME_ALL } = require('./config');

const REACTIONS = ['🔥', '🥚', '💯', '👏', '💀'];

function registerNamespace(io, db) {
  const store = createStore(db);
  const kit = createGameNamespace(io, db, {
    path: '/character-storm', appId: 'character-storm', prefix: 'cs', tag: 'CS',
    GameError, newGame: S.createGame, disposeGame: disposeTimers,
    snapshot: { version: 1, resume: (roomId, game) => rounds.resume(roomId, game, timing.resumeMinMs) },
  });
  const { ns } = kit;
  const roster = createRoster(kit);
  const rounds = createRounds(roster);
  const turns  = createTurns(roster, rounds, store);

  // 只有房主能做；其他人送來就忽略（畫面上本來就沒有按鈕）
  const hostOnly = run => (ctx, payload) => (kit.isHost(ctx.roomId, ctx.playerId) ? run(ctx, payload) : undefined);

  kit.register({
    hooks: createHooks(kit, roster, rounds),

    actions: {
      start: { host: '只有房主可以開始遊戲', run({ roomId, game }, { themePreference, seenWordIds }) {
        if (game.players.length < MIN_PLAYERS) throw new GameError('NOT_ENOUGH', `至少需要 ${MIN_PLAYERS} 位玩家！`);
        if (game.status !== 'waiting') return;
        if (themePreference !== undefined) game.themePreference = Number(themePreference);
        // 房主瀏覽器 localStorage 記錄的歷史題目 id，併入本房已用清單（跨房間不重複）
        if (Array.isArray(seenWordIds)) {
          for (const id of seenWordIds.slice(-MAX_SEEN_WORD_IDS)) {
            if (Number.isInteger(id) && id > 0 && !game.usedWordIds.includes(id)) game.usedWordIds.push(id);
          }
        }
        return turns.startGame(roomId, game);
      } },

      // ── 提示者 ──────────────────────────────────────────────
      'submit-hint'({ roomId, playerId, game }, { text }) {
        const player = S.findPlayer(game, playerId);
        if (!player || player.role === 'guesser') return;
        const quota     = game.roundPhase === 'round2' ? ROUND2_QUOTA : player.quota;
        const stripped  = String(text ?? '').replace(/\s/g, '');
        const wordChars = game.currentWord ? new Set([...game.currentWord.word]) : null;
        const { valid, reason } = validateHint(stripped, quota, wordChars);
        if (!valid) throw new GameError('INVALID_HINT', reason);

        const hintRecord = S.hintRecordOf(game);
        hintRecord[playerId] = stripped;
        ns.to(roomId).emit('cs:hint-progress', { submittedIds: Object.keys(hintRecord) });
        rounds.endHintsIfDone(roomId, game);
      },

      // 間諜發動技能（第一輪提示階段，每回合一次）；只回覆本人，不廣播
      'spy-target'({ playerId, game, socket }, { targetId }) {
        if (typeof targetId !== 'string') return;
        const check = spyLogic.validateSpyUse(game.spy, {
          playerId, targetId, roundPhase: game.roundPhase, providerIds: S.providersOf(game).map(p => p.id),
        });
        if (!check.ok) throw new GameError('SPY_INVALID', check.reason);
        game.spy.used     = true;
        game.spy.targetId = targetId;
        socket.emit('cs:spy-role', { isSpy: true, used: true, targetId });
      },

      // ── 猜題者 ──────────────────────────────────────────────
      'submit-guess'({ roomId, playerId, game }, { answer }) {
        if (S.getCurrentGuesser(game)?.id === playerId) rounds.resolveGuess(roomId, game, answer);
      },

      // ── 房主 ────────────────────────────────────────────────
      'next-round': hostOnly(({ roomId, game }) => {
        if (game.roundPhase === 'revealing') return turns.nextTurn(roomId, game);
      }),

      // 題庫用完：重複出題或結束
      'pool-decision': hostOnly(({ roomId, game }, { repeat }) => {
        if (game.roundPhase !== 'pool-exhausted') return;
        return repeat ? turns.repeatWords(roomId, game) : turns.finishForNoWord(roomId, game, '題庫已用完，本局結束。');
      }),

      // 再來一局
      continue: hostOnly(({ roomId, game }) => {
        clearTimer(game);
        S.resetProgress(game);
        return turns.startGame(roomId, game);
      }),

      // 重新一局：全員回到等待大廳，讓新玩家加入後再開始
      'reset-lobby': hostOnly(({ roomId, game }) => {
        clearTimer(game);
        S.resetToLobby(game);
        ns.to(roomId).emit('cs:lobby-reset', { players: roster.playerList(roomId, game) });
      }),

      'end-game': hostOnly(({ roomId, game }) => turns.finish(roomId, game)),

      'set-theme': hostOnly(({ roomId, game }, { themePreference }) => {
        const pref = Number(themePreference);
        if (!Number.isInteger(pref) || (pref < 0 && pref !== THEME_RANDOM && pref !== THEME_ALL)) return;
        game.themePreference = pref;
        ns.to(roomId).emit('cs:theme-changed', { themePreference: pref });
      }),

      // 丟火/丟雞蛋（觀戰者也可以）；不能對自己
      react: { allowSpectator: true, run({ roomId, playerId }, { toPlayerId, emoji }) {
        if (!toPlayerId || toPlayerId === playerId || !REACTIONS.includes(emoji)) return;
        ns.to(roomId).emit('cs:react', { fromPlayerId: playerId, toPlayerId, emoji });
      } },
    },
  });

  // 動態載入可用主題（題庫管理新增 / 刪除後會再次呼叫）
  async function refreshThemes() {
    const ids = await store.getAvailableThemes();
    if (ids) turns.setThemes(ids);
    console.log(ids ? '[CS] 可用題庫主題（weekday_bank）:' : '[CS] 使用預設題庫主題:', turns.getThemes().join(', '));
  }
  refreshThemes();

  return { refreshThemes, games: kit.games };
}

module.exports = { registerNamespace };
