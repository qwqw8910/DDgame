'use strict';

// ================================================================
//  默契字囊團 — 遊戲邏輯（/character-storm namespace）
//
//  房間管理（建立/加入/踢人/重連/觀戰）已委託給 server/room/index.js
//  本檔案只處理：遊戲開始、提示輸入、猜題、輪轉、結算
// ================================================================

const { registerRoomHandlers } = require('../room');
const { processHints, validateHint, normalizeAnswer, isAnswerCorrect, buildCollisions } = require('./filterLogic');
const { assignRoles }                = require('./roleAssign');
const { listThemes }                 = require('./themeStore');
const spyLogic                       = require('./spy');

const ROUND2_QUOTA  = 4;
const TIMER_SECONDS = 90;
const GUESS_GRACE_MS = 3000;
const GUESSER_OFFLINE_SKIP_MS = 15000; // 猜題者斷線超過此時間仍未回來 → 跳過本題
let AVAILABLE_THEMES = [0, 1, 2, 3]; // 啟動時由 DB 動態覆寫，題庫管理異動後刷新

// themePreference 特殊值：-1 = 每局隨機挑一個主題；-2 = 全部主題混成一個題庫
const THEME_RANDOM = -1;
const THEME_ALL    = -2;

let hasLoggedThemeColumnMissing = false;

function pickRandomTheme() {
  return AVAILABLE_THEMES[Math.floor(Math.random() * AVAILABLE_THEMES.length)];
}

// A/B 判定（Bulls & Cows）
function calculateAB(word, guess) {
  const wChars = [...word];
  const gChars = [...guess];
  if (!gChars.length) return { a: 0, b: 0 };
  let a = 0;
  const wRem = [], gRem = [];
  for (let i = 0; i < wChars.length; i++) {
    if (i < gChars.length && wChars[i] === gChars[i]) { a++; }
    else { wRem.push(wChars[i]); if (i < gChars.length) gRem.push(gChars[i]); }
  }
  let b = 0;
  for (const gc of gRem) {
    const idx = wRem.indexOf(gc);
    if (idx !== -1) { b++; wRem.splice(idx, 1); }
  }
  return { a, b };
}

// ────────────────────────────────────────────────────────────────
//  遊戲快取（只存遊戲狀態；房間/玩家清單與在線狀態由 RoomModule 的 roomCache 管理）
//
//  csCache[roomId] = {
//    maxPlayers, status, players (id/nickname/socketId/role/quota),
//    currentGuesserIndex, roundNumber, guesserHistory,
//    currentWord, usedWordIds, usedWords, themePreference, themeId,
//    roundPhase, round1Hints, round2Hints, symbolMap,
//    cachedRound1Result, cachedRound2Result,
//    timerEndsAt, _timerHandle
//  }
// ────────────────────────────────────────────────────────────────
const csCache = {};
const MAX_SEEN_WORD_IDS = 500;  // 避免 drawWord 的 not-in 查詢過長

function initGame(roomId, maxPlayers, themePreference = THEME_ALL) {
  csCache[roomId] = {
    maxPlayers,
    status:              'waiting',
    players:             [],
    currentGuesserIndex: 0,
    roundNumber:         0,
    guesserHistory:      [],
    currentWord:         null,
    usedWordIds:         [],
    usedWords:           [],
    themePreference,
    themeId:             null,
    roundPhase:          null,
    round1Hints:         {},
    round2Hints:         {},
    symbolMap:           {},
    spyEnabled:          false,   // 開房選項，整個房間固定
    spy:                 spyLogic.createSpyState(),
    cachedRound1Result:  null,
    cachedRound2Result:  null,
    timerEndsAt:         null,    // 目前階段（提示／作答）的截止時間（ms）
    _timerHandle:        null,
  };
  return csCache[roomId];
}

function getGame(roomId) { return csCache[roomId] || null; }

// 在線/房主判斷一律走 roomCache，避免雙寫 desync
function isOnline(roomCache, roomId, playerId) {
  return roomCache?.getEntry(roomId)?.players.find(p => p.id === playerId)?.is_online ?? false;
}

function isHost(roomCache, roomId, playerId) {
  return roomCache?.getEntry(roomId)?.room?.host_player_id === playerId;
}

// ── DB 工具（只有遊戲相關，房間/玩家 DB 操作已移至 RoomModule）──
function makeDB(db) {
  return {
    async upsertSessionRole(roomId, playerId, role, quota) {
      try {
        await db.from('character_storm_sessions').upsert(
          { room_id: roomId, player_id: playerId, role, quota: quota ?? null,
            updated_at: new Date().toISOString() },
          { onConflict: 'room_id,player_id' }
        );
      } catch (err) {
        if (err?.code !== '42P01') console.error('[CS] upsertSessionRole:', err.message);
      }
    },

    async getSessionRoles(roomId) {
      try {
        const { data } = await db.from('character_storm_sessions')
          .select('player_id, role, quota').eq('room_id', roomId);
        return data ?? [];
      } catch { return []; }
    },

    async drawWord(usedIds = [], themeId = 0) {
      const usedFilter = `(${usedIds.length ? usedIds.join(',') : 0})`;

      async function drawWithoutThemeFilter() {
        const { count, error: cE } = await db.from('character_storm_words')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true).not('id', 'in', usedFilter);
        if (cE) throw cE;
        if (!count) return null;
        const offset = Math.floor(Math.random() * count);
        const { data, error } = await db.from('character_storm_words')
          .select('*').eq('is_active', true)
          .not('id', 'in', usedFilter).range(offset, offset);
        if (error) throw error;
        return data?.[0] ?? null;
      }

      async function drawByTheme(id) {
        const { count, error: cE } = await db.from('character_storm_words')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true).eq('weekday_bank', id).not('id', 'in', usedFilter);
        if (cE) throw cE;
        if (!count) return null;
        const offset = Math.floor(Math.random() * count);
        const { data, error } = await db.from('character_storm_words')
          .select('*').eq('is_active', true)
          .eq('weekday_bank', id).not('id', 'in', usedFilter).range(offset, offset);
        if (error) throw error;
        return data?.[0] ?? null;
      }

      try {
        if (themeId === THEME_ALL) return await drawWithoutThemeFilter();
        const word = await drawByTheme(themeId);
        if (!word) return await drawWithoutThemeFilter();
        return word;
      } catch (error) {
        if (error?.code === '42703') {
          if (!hasLoggedThemeColumnMissing) {
            hasLoggedThemeColumnMissing = true;
            console.warn('[CS] weekday_bank 欄位不存在，已回退為舊題庫模式');
          }
          return await drawWithoutThemeFilter();
        }
        throw error;
      }
    },

    async getAvailableThemes() {
      try {
        const ids = (await listThemes(db)).map(t => t.id);
        return ids.length ? ids : null;
      } catch {
        return null; // 欄位不存在或查詢失敗，維持預設值
      }
    },
  };
}

// ── 計時器工具 ──────────────────────────────────────────────────
// 倒數只在階段開始（與重連）時送一次剩餘毫秒，前端用本地時鐘倒數；
// 送相對值而非截止時間戳，避免前後端時鐘不同步
function timerRemainingMs(game) {
  return game.timerEndsAt ? Math.max(0, game.timerEndsAt - Date.now()) : 0;
}

function emitTimer(target, game) {
  target.emit('cs:timer', { remainingMs: timerRemainingMs(game) });
}

function clearTimer(game) {
  if (game._timerHandle) { clearTimeout(game._timerHandle); game._timerHandle = null; }
  game.timerEndsAt = null;
}

// graceMs：前端倒數歸零後再等一下才由伺服器代為結算（讓前端自動送出的封包先到）
function startTimer(ns, roomId, game, onExpire, graceMs = 0) {
  clearTimer(game);
  game.timerEndsAt = Date.now() + TIMER_SECONDS * 1000;
  emitTimer(ns.to(roomId), game);
  game._timerHandle = setTimeout(async () => {
    game._timerHandle = null;
    game.timerEndsAt  = null;
    await onExpire().catch(err => console.error('[CS timer]', err.message));
  }, TIMER_SECONDS * 1000 + graceMs);
}

// ── 廣播工具 ─────────────────────────────────────────────────────
function buildPlayerList(game, roomCache, roomId) {
  return game.players.map(p => ({
    id: p.id, nickname: p.nickname, role: p.role, quota: p.quota,
    connected: isOnline(roomCache, roomId, p.id),
  }));
}

function getCurrentGuesser(game) { return game.players[game.currentGuesserIndex] ?? null; }

function pickRandomConnectedGuesserIndex(game, roomCache, roomId) {
  const candidates = game.players.map((p, i) => ({ p, i }))
    .filter(({ p }) => isOnline(roomCache, roomId, p?.id));
  if (!candidates.length) return 0;
  return candidates[Math.floor(Math.random() * candidates.length)].i;
}

function findNextGuesserIndex(game, roomCache, roomId) {
  const total = game.players.length;
  for (let i = 1; i <= total; i++) {
    const idx    = (game.currentGuesserIndex + i) % total;
    const player = game.players[idx];
    if (!player || !isOnline(roomCache, roomId, player.id)) continue;
    if (!game.guesserHistory.includes(player.id)) return idx;
  }
  return -1;
}

// 組出某位玩家看到的輪結果（猜題者無原文；提示者的原文會依間諜遮擋客製）
function buildResultPayload(cache, player) {
  const base = {
    hints: cache.hints, symbolMap: cache.symbolMap, isRound2: cache.isRound2,
    wordLength: cache.wordLength, spyMask: cache.spyMask,
  };
  if (player.role === 'guesser') return base;
  return { ...base, hintsProvider: spyLogic.maskProviderHints(cache.hintsProvider, cache._rawMask, player.id) };
}

// 間諜身分只告知本人；非間諜也會收到事件（isSpy:false），避免從事件有無推測身分
function emitSpyRole(sock, game, playerId) {
  if (!game.spy.spyId) return;
  const isSpy = game.spy.spyId === playerId;
  sock.emit('cs:spy-role', {
    isSpy,
    used:     isSpy ? game.spy.used : false,
    targetId: isSpy ? game.spy.targetId : null,
  });
}

// ── 核心：處理一輪提示 ────────────────────────────────────────────
async function processRoundHints(ns, roomId, game, isRound2, roomCache) {
  clearTimer(game);
  const hintRecord = isRound2 ? game.round2Hints : game.round1Hints;
  const providers  = game.players.filter(p => p.role !== 'guesser');
  const hints = providers
    .filter(p => hintRecord[p.id])
    .map(p => ({ id: p.id, text: hintRecord[p.id] }));

  const inheritedMap = isRound2 ? game.symbolMap : {};
  const { forProvider, forGuesser: rawForGuesser, symbolMap } = processHints(hints, inheritedMap);

  // 間諜遮擋只作用在第一輪；被指定者沒出牌則技能作廢
  if (!isRound2 && game.spy.used) {
    game.spy.mask = spyLogic.rollSpyMask(hints, game.spy.targetId);
  }
  const spyMask    = isRound2 ? null : game.spy.mask;
  const forGuesser = spyLogic.maskGuesserHints(rawForGuesser, spyMask);

  game.symbolMap  = symbolMap;
  game.roundPhase = isRound2 ? 'round2-result' : 'round1-result';

  // 快取原始資料；提示者視角依觀看者客製，所以發送／重連時才組 payload
  const _cache = {
    hints: forGuesser, hintsProvider: forProvider, symbolMap, isRound2,
    wordLength: [...(game.currentWord?.word ?? '')].length,
    spyMask: spyLogic.publicMask(spyMask),
    _rawMask: spyMask,
  };
  if (isRound2) game.cachedRound2Result = _cache;
  else          game.cachedRound1Result = _cache;

  const eventName = isRound2 ? 'cs:round2-result' : 'cs:round1-result';

  for (const player of game.players) {
    const sock = ns.sockets.get(player.socketId);
    if (!sock) continue;
    sock.emit(eventName, buildResultPayload(_cache, player));
  }

  // 作答倒數（+3 秒寬限）；猜題者斷線或卡住時代交空白，避免全房卡死
  const expectedPhase = game.roundPhase;
  startTimer(ns, roomId, game, async () => {
    if (game.roundPhase === expectedPhase) resolveGuess(ns, roomCache, roomId, game, '');
  }, GUESS_GRACE_MS);
}

function collectCollisions(game) {
  const rounds = [game.cachedRound1Result, game.cachedRound2Result]
    .filter(Boolean).map(c => c.hintsProvider);
  return buildCollisions(rounds, game.symbolMap ?? {});
}

// ── 核心：猜題者離開／長時間斷線 → 本題作廢，交給房主按「下一位」──
function abortGuesserTurn(ns, roomId, game) {
  clearTimer(game);
  game.guesserLeft = true;
  game.roundPhase  = 'revealing';
  ns.to(roomId).emit('cs:guess-result', {
    correct: false, answer: '', word: game.currentWord?.word ?? null,
    author: game.currentWord?.author ?? null, wasRound2: true, a: 0, b: 0,
    skipped: true,
  });
}

const ACTIVE_PHASES = ['round1', 'round1-result', 'round2', 'round2-result'];

// ── 核心：結算一次猜題（猜題者送出，或伺服器端逾時代交空白）──────
function resolveGuess(ns, roomCache, roomId, game, answer) {
  // 只有作答階段才接受答案，避免提示階段提早猜或重複結算
  if (!['round1-result', 'round2-result'].includes(game.roundPhase)) return;

  const isRound2 = game.roundPhase === 'round2-result';
  const trimmed  = (answer ?? '').trim();
  const word     = game.currentWord?.word ?? '';
  const correct  = isAnswerCorrect(trimmed, word, game.currentWord?.aliases);
  const ab       = calculateAB(normalizeAnswer(word), normalizeAnswer(trimmed));

  game.roundPhase = 'revealing';
  clearTimer(game);

  const shouldRevealWord = correct || isRound2;
  ns.to(roomId).emit('cs:guess-result', {
    correct, answer: trimmed,
    word:      shouldRevealWord ? game.currentWord?.word  : null,
    author:    shouldRevealWord ? game.currentWord?.author : null,
    wasRound2: isRound2, a: ab.a, b: ab.b,
    // 題目揭曉時一併揭曉被間諜遮住的字（不含間諜身分）
    spyReveal: shouldRevealWord ? (game.spy.mask ?? null) : null,
    // 揭曉時公布撞字：哪些字被代換成符號、誰用過
    collisions: shouldRevealWord ? collectCollisions(game) : null,
  });

  if (!correct && !isRound2) setTimeout(() => startRound2(ns, roomCache, roomId, game), 2000);
}

// ── 核心：開始新一輪（新猜題者）─────────────────────────────────
async function startNewGuesserRound(ns, DB, roomCache, roomId, game) {
  game.round1Hints = {};
  game.round2Hints = {};
  game.symbolMap   = {};
  game.roundPhase  = 'round1';

  const assignments = assignRoles(game.players, game.currentGuesserIndex);
  for (const { id, role, quota } of assignments) {
    const p = game.players.find(p => p.id === id);
    if (p) { p.role = role; p.quota = quota; }
  }

  // 持久化角色分配（server 重啟後可還原）
  for (const { id, role, quota } of assignments) {
    await DB.upsertSessionRole(roomId, id, role, quota).catch(() => {});
  }

  ns.to(roomId).emit('cs:round1-start', {
    roundNumber:         game.roundNumber,
    currentGuesserIndex: game.currentGuesserIndex,
    players:             buildPlayerList(game, roomCache, roomId),
  });

  // 間諜：人數達門檻時，從在線提示者中隨機指派（每個猜題回合重抽）
  const providerIds   = game.players.filter(p => p.role !== 'guesser' && isOnline(roomCache, roomId, p.id)).map(p => p.id);
  const spyCandidates = game.spyEnabled && spyLogic.canHaveSpy(providerIds.length) ? providerIds : [];
  game.spy = spyLogic.createSpyState(spyLogic.pickSpyId(spyCandidates));

  for (const player of game.players) {
    const sock = ns.sockets.get(player.socketId);
    if (!sock) continue;
    sock.emit('cs:role-assigned', { role: player.role, quota: player.quota });
    emitSpyRole(sock, game, player.id);
  }

  await beginWordPhase(ns, DB, roomCache, roomId, game);
}

function finishForNoWord(ns, roomCache, roomId, game, message) {
  clearTimer(game);
  game.status = 'finished'; game.roundPhase = null;
  ns.to(roomId).emit('cs:error', { code: 'NO_WORD_LEFT', message });
  ns.to(roomId).emit('cs:finished', { players: buildPlayerList(game, roomCache, roomId) });
}

// 抽題並開始提示倒數。題庫抽完時不自動重複出題，改問房主（cs:pool-decision）
async function beginWordPhase(ns, DB, roomCache, roomId, game) {
  // 不同主題可能有同一個詞（「全部主題」模式），抽到本局用過的詞就排除該筆重抽
  const drawUnused = async () => {
    let w = await DB.drawWord(game.usedWordIds, game.themeId ?? 0).catch(() => null);
    for (let retry = 0; w && game.usedWords.includes(w.word) && retry < 20; retry++) {
      game.usedWordIds.push(w.id);
      w = await DB.drawWord(game.usedWordIds, game.themeId ?? 0).catch(() => null);
    }
    return w;
  };
  const word = await drawUnused();
  if (!word) {
    if (game.usedWordIds.length > 0) {
      // used 清單跨局累積；題庫抽完（或只剩重複詞）→ 讓房主決定要不要重複出題
      clearTimer(game);
      game.roundPhase = 'pool-exhausted';
      ns.to(roomId).emit('cs:pool-exhausted', {});
    } else {
      finishForNoWord(ns, roomCache, roomId, game, '題庫沒有可用的題目，無法開始。');
    }
    return;
  }

  game.currentWord = word;
  game.usedWordIds.push(word.id);
  game.usedWords.push(word.word);
  // 只送題目 id（不含內容，猜題者不會因此得知答案），讓各端 localStorage 記錄
  ns.to(roomId).emit('cs:word-used', { id: word.id });

  for (const player of game.players.filter(p => p.role !== 'guesser')) {
    const sock = ns.sockets.get(player.socketId);
    sock?.emit('cs:word-revealed', { word: word.word, category: word.category, author: word.author ?? null });
  }

  startTimer(ns, roomId, game, async () => {
    await processRoundHints(ns, roomId, game, false, roomCache);
  });
}

// ── 核心：啟動第二輪 ─────────────────────────────────────────────
async function startRound2(ns, roomCache, roomId, game) {
  game.round2Hints = {};
  game.roundPhase  = 'round2';

  for (const p of game.players) {
    if (p.role !== 'guesser') p.quota = ROUND2_QUOTA;
  }

  ns.to(roomId).emit('cs:round2-start', { players: buildPlayerList(game, roomCache, roomId) });

  for (const player of game.players) {
    const sock = ns.sockets.get(player.socketId);
    if (!sock) continue;
    sock.emit('cs:role-assigned', { role: player.role, quota: player.quota });
  }

  for (const player of game.players.filter(p => p.role !== 'guesser')) {
    const sock = ns.sockets.get(player.socketId);
    sock?.emit('cs:word-revealed', {
      word: game.currentWord?.word,
      category: game.currentWord?.category,
      author: game.currentWord?.author,
    });
  }

  startTimer(ns, roomId, game, async () => {
    await processRoundHints(ns, roomId, game, true, roomCache);
  });
}

// ================================================================
//  主入口：registerNamespace
// ================================================================
function registerNamespace(io, db) {
  const DB = makeDB(db);
  const ns = io.of('/character-storm');

  // ── 房間 Hooks（接橋 RoomModule ↔ 遊戲邏輯）────────────────
  // 用來讓 hooks 存取 roomCache（onPlayerJoined 初始化 csCache 時需要）
  let _roomCache = null;

  const hooks = {
    appId:      'character-storm',
    minPlayers: 2,

    // 這款的進度只記在 game.status，不會更新 room.status
    isWaiting(roomId) {
      const game = getGame(roomId);
      return !game || game.status === 'waiting';
    },

    canJoinAsPlayer(roomId) {
      const game = getGame(roomId);
      if (!game || game.status === 'waiting' || game.status === 'finished') return true;
      if (game.roundPhase === 'revealing') return true;
      return false;
    },

    spectatorCanUpgrade(roomId) {
      const game = getGame(roomId);
      if (!game || game.status === 'waiting' || game.status === 'finished') return true;
      if (game.roundPhase === 'revealing') return true;
      return false;
    },

    buildGameState(roomId) {
      const game = getGame(roomId);
      if (!game) return null;
      return {
        status:              game.status,
        roundPhase:          game.roundPhase,
        roundNumber:         game.roundNumber,
        currentGuesserIndex: game.currentGuesserIndex,
        themePreference:     game.themePreference,
        timerRemaining:      Math.ceil(timerRemainingMs(game) / 1000),
        players:             buildPlayerList(game, _roomCache, roomId),
      };
    },

    async onPlayerJoined(socket, roomId, playerId, isReconnect) {
      let game = getGame(roomId);
      if (!game) {
        // csCache 尚未建立 → 從 roomCache 同步初始化
        const entry = _roomCache?.getEntry(roomId);
        if (!entry) return;
        const pref = entry.room.options?.themePreference ?? THEME_ALL;
        game = initGame(roomId, entry.room.max_players, pref);
        game.spyEnabled = !!entry.room.options?.spyEnabled;
        for (const p of entry.players) {
          // 優先用當前 socket，其次從 namespace 查找已連線的 socket
          let socketId = null;
          if (p.id === playerId) {
            socketId = socket.id;
          } else {
            for (const [sid, s] of ns.sockets) {
              if (s.data?.playerId === p.id) { socketId = sid; break; }
            }
          }
          game.players.push({
            id: p.id, nickname: p.nickname,
            socketId,
            role: null, quota: null,
          });
        }
        console.log(`[CS] initGame from roomCache: ${roomId} (${game.players.length} players)`);
        return; // 新人不需補發遊戲狀態
      }

      // 同步 socketId
      const p = game.players.find(p => p.id === playerId);
      if (p) {
        p.socketId = socket.id;
      } else {
        // 新玩家後加入（觀戰升玩家等）
        const entry = _roomCache?.getEntry(roomId);
        const rp = entry?.players.find(ep => ep.id === playerId);
        game.players.push({
          id: playerId, nickname: rp?.nickname ?? '', socketId: socket.id,
          role: null, quota: null,
        });
      }

      if (!isReconnect) return;

      // 猜題者及時回來 → 取消「斷線跳過本題」
      if (game._guesserOfflineHandle && getCurrentGuesser(game)?.id === playerId) {
        clearTimeout(game._guesserOfflineHandle);
        game._guesserOfflineHandle = null;
      }

      // 重連：補發遊戲狀態
      if (game.roundPhase === 'pool-exhausted') socket.emit('cs:pool-exhausted', {});
      if (p?.role) socket.emit('cs:role-assigned', { role: p.role, quota: p.quota });
      if (p) emitSpyRole(socket, game, p.id);

      const phase = game.roundPhase;
      if (['round1', 'round2'].includes(phase) && p?.role !== 'guesser' && game.currentWord) {
        socket.emit('cs:word-revealed', {
          word: game.currentWord.word, category: game.currentWord.category,
          author: game.currentWord.author ?? null,
        });
      }
      if (phase === 'round1-result' && game.cachedRound1Result) {
        socket.emit('cs:round1-result', buildResultPayload(game.cachedRound1Result, p ?? {}));
      }
      if (phase === 'round2-result') {
        if (game.cachedRound1Result) socket.emit('cs:round1-result', buildResultPayload(game.cachedRound1Result, p ?? {}));
        if (game.cachedRound2Result) socket.emit('cs:round2-result', buildResultPayload(game.cachedRound2Result, p ?? {}));
      }
      // 必須在 round*-result 之後：前端收到結果會重置倒數
      if (game.timerEndsAt) emitTimer(socket, game);
      const hintRecord = phase === 'round2' ? game.round2Hints : game.round1Hints;
      if (['round1', 'round2'].includes(phase)) {
        socket.emit('cs:hint-progress', { submittedIds: Object.keys(hintRecord) });
      }
    },

    onPlayerLeft(roomId, playerId, reason) {
      const game = getGame(roomId);
      if (!game) return;

      const p = game.players.find(p => p.id === playerId);
      if (!p) return;

      if (reason === 'disconnect') {
        p.socketId = null;
        // 猜題者斷線：給重連寬限，逾時仍離線就直接跳過本題，不讓全房等滿計時
        if (p.role === 'guesser' && ACTIVE_PHASES.includes(game.roundPhase)) {
          clearTimeout(game._guesserOfflineHandle);
          const turn = game.roundNumber;
          game._guesserOfflineHandle = setTimeout(() => {
            game._guesserOfflineHandle = null;
            if (game.roundNumber !== turn || !ACTIVE_PHASES.includes(game.roundPhase)) return;
            if (getCurrentGuesser(game)?.id !== playerId || isOnline(_roomCache, roomId, playerId)) return;
            abortGuesserTurn(ns, roomId, game);
          }, GUESSER_OFFLINE_SKIP_MS);
        }
      } else {
        const leftIndex = game.players.findIndex(pp => pp.id === playerId);
        game.players = game.players.filter(p => p.id !== playerId);
        // players 陣列縮短後，currentGuesserIndex 必須跟著位移，否則猜題者會變成別人
        if (leftIndex !== -1 && leftIndex <= game.currentGuesserIndex) {
          game.currentGuesserIndex -= 1;
        }
        if (leftIndex !== -1 && leftIndex === game.currentGuesserIndex + 1
            && ['round1', 'round1-result', 'round2', 'round2-result'].includes(game.roundPhase)
            && p.role === 'guesser') {
          // 猜題者本人離開 → 本題作廢，交給房主按「下一位」
          abortGuesserTurn(ns, roomId, game);
          return;
        }
      }

      // 房主轉移由統一房間模組處理

      // 若在提示輸入中且剩餘在線提示者全已送出 → 提前結束倒數
      if (['round1', 'round2'].includes(game.roundPhase)) {
        const isRound2 = game.roundPhase === 'round2';
        const hintRecord = isRound2 ? game.round2Hints : game.round1Hints;
        const activeProviders = game.players.filter(pp =>
          pp.role !== 'guesser' && isOnline(_roomCache, roomId, pp.id));
        if (activeProviders.length > 0 && activeProviders.every(pp => hintRecord[pp.id])) {
          processRoundHints(ns, roomId, game, isRound2, _roomCache).catch(console.error);
        }
      }
    },

    onSpectatorUpgraded(socket, roomId, playerId) {
      const game = getGame(roomId);
      if (!game) return;
      if (!game.players.find(p => p.id === playerId)) {
        game.players.push({
          id: playerId, nickname: '', socketId: socket.id,
          role: null, quota: null,
        });
      }
    },
  };

  // 掛載房間模組
  const { roomCache } = registerRoomHandlers(ns, db, hooks);
  _roomCache = roomCache; // 讓 hooks 的函數存取 roomCache

  // ── 動態載入可用 themes（題庫管理新增 / 刪除後會再次呼叫）────
  function refreshThemes() {
    return DB.getAvailableThemes().then(ids => {
      if (ids) {
        AVAILABLE_THEMES = ids;
        console.log('[CS] 可用題庫主題（weekday_bank）:', ids.join(', '));
      } else {
        console.log('[CS] 使用預設題庫主題:', AVAILABLE_THEMES.join(', '));
      }
    });
  }
  refreshThemes();

  // ── 遊戲 Handlers ───────────────────────────────────────────
  ns.on('connection', (socket) => {
    console.log(`[CS] connect: ${socket.id}`);

    // ── 開始遊戲（房主）──────────────────────────────────
    socket.on('cs:start', async ({ roomId, themePreference, seenWordIds }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId) return;
      try {
        const game = getGame(roomId);
        if (!game) return socket.emit('cs:error', { code: 'ROOM_NOT_FOUND', message: '房間不存在' });
        if (!isHost(_roomCache, roomId, playerId))
          return socket.emit('cs:error', { code: 'FORBIDDEN', message: '只有房主可以開始遊戲' });
        if (game.players.length < hooks.minPlayers)
          return socket.emit('cs:error', { code: 'NOT_ENOUGH', message: `至少需要 ${hooks.minPlayers} 位玩家！` });
        if (game.status !== 'waiting') return;

        if (themePreference !== undefined) game.themePreference = Number(themePreference);
        game.status              = 'playing';
        game.currentGuesserIndex = pickRandomConnectedGuesserIndex(game, _roomCache, roomId);
        game.themeId             = game.themePreference === THEME_RANDOM ? pickRandomTheme() : game.themePreference;
        game.roundNumber         = 1;
        game.guesserHistory      = [];
        // usedWordIds / usedWords 跨局保留（同房間連玩不重複），題庫耗盡時才在 startNewGuesserRound 重置
        // 房主瀏覽器 localStorage 記錄的歷史題目 id，併入本房已用清單（跨房間不重複）
        if (Array.isArray(seenWordIds)) {
          for (const id of seenWordIds.slice(-MAX_SEEN_WORD_IDS)) {
            if (Number.isInteger(id) && id > 0 && !game.usedWordIds.includes(id)) game.usedWordIds.push(id);
          }
        }

        await startNewGuesserRound(ns, DB, _roomCache, roomId, game);
      } catch (err) {
        console.error('[CS cs:start]', err.message);
        socket.emit('cs:error', { code: 'START_FAILED', message: err.message });
      }
    });

    // ── 送出提示（提示者）────────────────────────────────
    socket.on('cs:submit-hint', async ({ roomId, text }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId) return;
      try {
        const game   = getGame(roomId);
        if (!game) return;
        const player = game.players.find(p => p.id === playerId);
        if (!player || player.role === 'guesser') return;

        const isRound2 = game.roundPhase === 'round2';
        const quota    = isRound2 ? ROUND2_QUOTA : player.quota;
        const stripped = (text || '').replace(/\s/g, '');

        const wordChars = game.currentWord ? new Set([...game.currentWord.word]) : null;
        const { valid, reason } = validateHint(stripped, quota, wordChars);
        if (!valid) { socket.emit('cs:error', { code: 'INVALID_HINT', message: reason }); return; }

        if (isRound2) game.round2Hints[playerId] = stripped;
        else          game.round1Hints[playerId]  = stripped;

        const hintRecord   = isRound2 ? game.round2Hints : game.round1Hints;
        const submittedIds = Object.keys(hintRecord);
        ns.to(roomId).emit('cs:hint-progress', { submittedIds });

        // 離線（含斷線房主殘影）的提示者不列入等待名單
        const providers = game.players.filter(p =>
          p.role !== 'guesser' && isOnline(_roomCache, roomId, p.id));
        if (providers.every(p => hintRecord[p.id])) {
          await processRoundHints(ns, roomId, game, isRound2, _roomCache);
        }
      } catch (err) {
        console.error('[CS cs:submit-hint]', err.message);
        socket.emit('cs:error', { code: 'HINT_FAILED', message: err.message });
      }
    });

    // ── 間諜發動技能（第一輪提示階段，每回合一次）──────────
    socket.on('cs:spy-target', ({ roomId, targetId }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId || typeof targetId !== 'string') return;
      const game = getGame(roomId);
      if (!game) return;
      const providerIds = game.players.filter(p => p.role !== 'guesser').map(p => p.id);
      const check = spyLogic.validateSpyUse(game.spy, {
        playerId, targetId, roundPhase: game.roundPhase, providerIds,
      });
      if (!check.ok) return socket.emit('cs:error', { code: 'SPY_INVALID', message: check.reason });
      game.spy.used     = true;
      game.spy.targetId = targetId;
      // 只回覆間諜本人，不廣播
      socket.emit('cs:spy-role', { isSpy: true, used: true, targetId });
    });

    // ── 送出答案（猜題者）────────────────────────────────
    socket.on('cs:submit-guess', async ({ roomId, answer }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId) return;
      try {
        const game    = getGame(roomId);
        if (!game) return;
        const guesser = getCurrentGuesser(game);
        if (!guesser || guesser.id !== playerId) return;
        resolveGuess(ns, _roomCache, roomId, game, answer);
      } catch (err) {
        console.error('[CS cs:submit-guess]', err.message);
      }
    });

    // ── 下一位猜題者（房主）──────────────────────────────
    socket.on('cs:next-round', async ({ roomId }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId) return;
      try {
        const game = getGame(roomId);
        if (!game || !isHost(_roomCache, roomId, playerId)) return;
        if (game.roundPhase !== 'revealing') return;

        const prevGuesser = game.guesserLeft ? null : getCurrentGuesser(game);
        game.guesserLeft = false;
        if (prevGuesser) game.guesserHistory.push(prevGuesser.id);

        const nextIndex = findNextGuesserIndex(game, _roomCache, roomId);
        if (nextIndex === -1) {
          game.status = 'finished'; game.roundPhase = null;
          clearTimer(game);
          ns.to(roomId).emit('cs:finished', { players: buildPlayerList(game, _roomCache, roomId) });
        } else {
          game.currentGuesserIndex = nextIndex;
          game.roundNumber        += 1;
          await startNewGuesserRound(ns, DB, _roomCache, roomId, game);
        }
      } catch (err) { console.error('[CS cs:next-round]', err.message); }
    });

    // ── 題庫用完：房主決定重複出題或結束（房主）──────────
    socket.on('cs:pool-decision', async ({ roomId, repeat }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId) return;
      try {
        const game = getGame(roomId);
        if (!game || !isHost(_roomCache, roomId, playerId)) return;
        if (game.roundPhase !== 'pool-exhausted') return;
        if (repeat) {
          game.usedWordIds = [];
          game.usedWords   = [];
          await beginWordPhase(ns, DB, _roomCache, roomId, game);
        } else {
          finishForNoWord(ns, _roomCache, roomId, game, '題庫已用完，本局結束。');
        }
      } catch (err) { console.error('[CS cs:pool-decision]', err.message); }
    });

    // ── 繼續下一局（房主）────────────────────────────────
    socket.on('cs:continue', async ({ roomId }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId) return;
      try {
        const game = getGame(roomId);
        if (!game || !isHost(_roomCache, roomId, playerId)) return;

        clearTimer(game);  // 遊戲進行中「重新一局」時，先停掉上一局的計時器
        game.status = 'playing';
        game.currentGuesserIndex = pickRandomConnectedGuesserIndex(game, _roomCache, roomId);
        game.themeId  = game.themePreference === THEME_RANDOM ? pickRandomTheme() : game.themePreference;
        game.roundNumber = 1; game.guesserHistory = [];
        game.symbolMap = {}; game.round1Hints = {}; game.round2Hints = {};
        game.roundPhase = null; game.cachedRound1Result = null; game.cachedRound2Result = null;

        await startNewGuesserRound(ns, DB, _roomCache, roomId, game);
      } catch (err) { console.error('[CS cs:continue]', err.message); }
    });

    // ── 重新一局：全員回到等待大廳（房主），讓新玩家加入後再開始 ──
    socket.on('cs:reset-lobby', ({ roomId }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId) return;
      const game = getGame(roomId);
      if (!game || !isHost(_roomCache, roomId, playerId)) return;
      clearTimer(game);
      game.status = 'waiting'; game.roundPhase = null;
      game.currentWord = null; game.currentGuesserIndex = 0; game.roundNumber = 0;
      game.guesserHistory = [];
      game.symbolMap = {}; game.round1Hints = {}; game.round2Hints = {};
      game.cachedRound1Result = null; game.cachedRound2Result = null;
      game.guesserLeft = false;
      game.spy = spyLogic.createSpyState();
      game.timerRemaining = TIMER_SECONDS;
      for (const p of game.players) { p.role = null; p.quota = null; }
      ns.to(roomId).emit('cs:lobby-reset', { players: buildPlayerList(game, _roomCache, roomId) });
    });

    // ── 結束遊戲（房主）──────────────────────────────────
    socket.on('cs:end-game', ({ roomId }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId) return;
      const game = getGame(roomId);
      if (!game || !isHost(_roomCache, roomId, playerId)) return;
      clearTimer(game);
      game.status = 'finished'; game.roundPhase = null;
      ns.to(roomId).emit('cs:finished', { players: buildPlayerList(game, _roomCache, roomId) });
    });

    // ── 更改主題（房主）──────────────────────────────────
    socket.on('cs:set-theme', ({ roomId, themePreference }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId) return;
      const game = getGame(roomId);
      if (!game || !isHost(_roomCache, roomId, playerId)) return;
      const pref = Number(themePreference);
      if (!Number.isInteger(pref) || (pref < 0 && pref !== THEME_RANDOM && pref !== THEME_ALL)) return;
      game.themePreference = pref;
      ns.to(roomId).emit('cs:theme-changed', { themePreference: pref });
    });

    // ── 丟火/丟雞蛋互動（任何玩家都可對其他人發動）────────
    socket.on('cs:react', ({ roomId, toPlayerId, emoji }) => {
      const { playerId } = socket.data ?? {};
      if (!roomId || !playerId || !toPlayerId || !emoji) return;
      if (playerId === toPlayerId) return; // 不能對自己
      // 只允許合法 emoji
      const ALLOWED = ['🔥', '🥚', '💯', '👏', '💀'];
      if (!ALLOWED.includes(emoji)) return;
      ns.to(roomId).emit('cs:react', { fromPlayerId: playerId, toPlayerId, emoji });
    });
  });

  console.log('[CS] /character-storm namespace registered (RoomModule enabled)');
  return { refreshThemes };
}

module.exports = { registerNamespace };
