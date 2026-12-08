'use strict';

// ================================================================
//  甜點守衛戰 — 事件轉接（/gem-td namespace）
//
//  房間管理全部委託給 server/room，共用的推送／錯誤回報／封存清理由 lib/gameNamespace 處理。
//  rooms.app_id = 'gem-td'，max_players = 1–6。
//  規則全在 gameLogic.js / waveSim.js；本檔只負責：事件 → gameLogic、計時器、狀態推送。
//  - gt:state：每人專屬視圖，只在狀態變動時推送
//  - gt:frame：波次中的快照，只送觀看者正在看的那張地圖；用 volatile 發送，掉幀由下一幀補上，
//    也不會被 connectionStateRecovery 累積
//  遊戲狀態只存在記憶體；server 重啟後房間會回到大廳。
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const L = require('./gameLogic');
const { packView, WIRE_VERSION } = require('./wire');
const { saveRecords } = require('./leaderboard');
const { appendPlaytest } = require('./playtestLog');

const TICK_MS = 100;
const TICK_SECONDS = TICK_MS / 1000;
const FRAME_EVERY_TICKS = 2;
const READY_COUNTDOWN_MS = 2000;
const IDLE_RETRY_MS = 5000; // 全員離線時暫停，每隔一段時間再看一次

function clearTimers(game) {
  if (game._timer) { clearTimeout(game._timer); game._timer = null; }
  if (game._ticker) { clearInterval(game._ticker); game._ticker = null; }
  if (game._builderTicker) { clearInterval(game._builderTicker); game._builderTicker = null; }
}

function registerNamespace(io, db) {
  const kit = createGameNamespace(io, db, {
    path: '/gem-td', appId: 'gem-td', prefix: 'gt', tag: 'GemTD',
    GameError: L.GameError,
    newGame: () => ({ ...L.createGame(), names: {}, _timer: null, _ticker: null }),
    disposeGame: clearTimers,
    viewFor(roomId, game, socket) {
      const view = L.buildView(game, socket.data.playerId, socket.data.gtWatch);
      view.names = game.names;
      view.hostId = kit.hostOf(roomId);
      view.serverNow = Date.now();
      // 送出前壓縮（去掉重複的塔清單），前端 applyView 還原。只給連線時聲明支援的前端：
      // PWA 可能還跑著舊版，舊版收到壓縮格式會壞，所以沒聲明的照舊送原格式
      return Number(socket.handshake.auth?.gtWire) === WIRE_VERSION ? packView(view) : view;
    },
  });
  const { ns, pushState, notice, getGame, socketsInRoom, refreshNames, roomPlayers } = kit;

  // ── 計時 ─────────────────────────────────────────────────────
  // 計時器裡丟出的錯誤沒有人接，會讓整個 Node 程式掛掉、所有遊戲一起斷線。
  // 這裡接住：記 log，先試著照常結束這一波；連結束都失敗就中止這一局、回到大廳，其他房間不受影響。
  function abortGame(roomId, game, err, where) {
    console.error(`[GemTD ${where}] 房間 ${roomId}`, err);
    try {
      backToLobby(roomId, game, '伺服器發生錯誤，本局中止，回到大廳。');
    } catch (err2) {
      clearTimers(game);
      console.error(`[GemTD ${where}] 房間 ${roomId} 回大廳也失敗`, err2);
    }
  }
  function safeEndWave(roomId, game, where) {
    try {
      endWave(roomId, game);
    } catch (err) {
      abortGame(roomId, game, err, where);
    }
  }

  // 合作迷宮的建造者：建造階段每 100ms 往前走一步；位置進度走 volatile 的 gt:builders，工作起訖走 gt:state
  function startBuilderTicker(roomId, game) {
    if (!L.isBuilderMode(game)) return;
    // setInterval(100) 實際約每 107ms 才跑一次（Windows 計時器精度），固定用 0.1 秒會讓建造者的走路與施工慢約 7%，
    // 前端預測就會越走越領先。步進量改用真正經過的時間（上限 0.3 秒，暫停或離線後回來不會一次跳很遠）。
    let lastAt = Date.now();
    game._builderTicker = setInterval(() => {
      const at = Date.now();
      const dt = Math.min(0.3, (at - lastAt) / 1000);
      lastAt = at;
      if (getGame(roomId) !== game || game.phase !== 'build') return clearTimers(game);
      if (game.paused || !kit.onlinePlayerIds(roomId).length) return;
      let step;
      try {
        step = L.stepBuilders(game, dt);
      } catch (err) {
        return console.error('[GemTD builder]', err);
      }
      for (const e of step.errors) {
        for (const s of socketsInRoom(roomId)) if (s.data.playerId === e.playerId) kit.emitError(s, e.code, e.message);
      }
      if (step.changed) pushState(roomId);
      const frame = L.builderFrame(game);
      if (frame) ns.to(roomId).volatile.emit('gt:builders', frame);
    }, TICK_MS);
    game._builderTicker.unref?.();
  }

  function scheduleBuild(roomId, game) {
    clearTimers(game);
    if (!game.paused) startBuilderTicker(roomId, game);
    if (game.buildEndsAt === null || game.paused) return;
    game._timer = setTimeout(() => {
      game._timer = null;
      if (getGame(roomId) !== game || game.phase !== 'build') return;
      try {
        // 全員離線就不開波，避免沒人看的時候被打爆
        if (!kit.onlinePlayerIds(roomId).length) {
          game.buildEndsAt = Date.now() + IDLE_RETRY_MS;
          return scheduleBuild(roomId, game);
        }
        launchWave(roomId, game);
      } catch (err) {
        abortGame(roomId, game, err, 'launch');
      }
    }, Math.max(0, game.buildEndsAt - Date.now()));
    game._timer.unref?.();
  }

  function launchWave(roomId, game) {
    clearTimers(game);
    L.startWave(game);
    pushState(roomId);

    let ticks = 0;
    game._ticker = setInterval(() => {
      if (getGame(roomId) !== game || game.phase !== 'wave') return clearTimers(game);
      if (game.paused || !kit.onlinePlayerIds(roomId).length) return; // 暫停或全員離線

      const out = [];
      let changed = false;
      try {
        for (let i = 0; i < game.speed; i++) {
          const step = L.tick(game, TICK_SECONDS);
          out.push(...step.out);
          if (step.changed) changed = true;
          if (step.done) {
            announceOut(roomId, game, out);
            return safeEndWave(roomId, game, 'end-wave');
          }
        }
      } catch (err) {
        console.error('[GemTD tick]', err);
        return safeEndWave(roomId, game, 'end-wave');
      }
      try {
        for (const msg of L.bossDownNotices(game)) notice(roomId, msg);
        if (out.length) announceOut(roomId, game, out);
        if (out.length || changed) pushState(roomId); // changed：有牆被打破，路線與塔變了
        if (++ticks % FRAME_EVERY_TICKS === 0) sendFrames(roomId, game);
      } catch (err) {
        // 通知或送畫面失敗：這一格跳過，遊戲照常（下一格再送）
        console.error(`[GemTD frame] 房間 ${roomId}`, err);
      }
    }, TICK_MS);
    game._ticker.unref?.();
  }

  function sendFrames(roomId, game) {
    // 只組有人正在看的地圖；其他地圖的快照沒人收，不必花力氣組
    const targets = socketsInRoom(roomId).map(s => ({ s, id: L.resolveWatch(game, s.data.playerId, s.data.gtWatch) }));
    const frames = L.buildFrames(game, new Set(targets.map(t => t.id)));
    // 環形接力：整圈只有一份快照，所有人收到同一份
    if (frames.ring) {
      for (const { s } of targets) s.volatile.emit('gt:frame', frames.ring);
      return;
    }
    for (const { s, id } of targets) {
      if (frames[id]) s.volatile.emit('gt:frame', frames[id]);
    }
  }

  function announceOut(roomId, game, ids) {
    for (const id of ids) notice(roomId, `${game.names[id] ?? '玩家'} 出局了`);
  }

  // 合作迷宮試玩紀錄：只寫檔，不進排行榜；同一局只寫一次（房主中途結束也會寫，aborted = true）
  function savePlaytest(game) {
    if (!game.playtest) return;
    appendPlaytest(game.playtest).catch(err => console.error('[GemTD] playtest log', err)); // 不 await：寫檔不卡遊戲
    game.playtest = null;
  }

  function closeFinished(roomId, game) {
    clearTimers(game);
    if (game.records) {
      refreshNames(roomId, game);
      saveRecords(db, roomId, game.records, game.names).catch(err => console.error('[GemTD leaderboard]', err));
      game.records = null; // 同一場只寫一次
    }
    savePlaytest(game);
    kit.setRoomStatus(roomId, 'finished');
    pushState(roomId);
    kit.offerSeatToSpectators(roomId);
  }

  function endWave(roomId, game) {
    clearTimers(game);
    const { finished } = L.finishWave(game, { now: Date.now() });
    if (finished) return closeFinished(roomId, game);
    scheduleBuild(roomId, game);
    pushState(roomId);
  }

  // 線上玩家都準備好：縮短倒數，稍後開波
  function checkReady(roomId, game) {
    if (game.phase !== 'build' || game.paused || !L.allReady(game, kit.onlinePlayerIds(roomId))) return;
    const target = Date.now() + READY_COUNTDOWN_MS;
    if (game.buildEndsAt === null || game.buildEndsAt > target) {
      game.buildEndsAt = target;
      scheduleBuild(roomId, game);
    }
  }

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
    const { changed, remaining, finished } = L.leavePlayer(game, playerId);
    if (changed && remaining < L.MIN_PLAYERS && game.phase !== 'finished') {
      return backToLobby(roomId, game, '所有玩家都離開了，本局中止，回到大廳。');
    }
    if (finished) return closeFinished(roomId, game);
    checkReady(roomId, game);
    pushState(roomId);
  }

  const joinable = (roomId) => {
    const game = getGame(roomId);
    return !game || game.phase === 'waiting' || game.phase === 'finished';
  };

  // 玩家動作的共用外殼：單一真人的環形接力時，動作作用在正在看的那一區（開發與測試用）；成功後推送狀態
  const playerAction = run => ({ socket, roomId, game, playerId }, payload) => {
    run({ roomId, game, playerId: L.actorOf(game, playerId, socket.data.gtWatch) }, payload);
    pushState(roomId);
  };

  kit.register({
    hooks: {
      minPlayers: L.MIN_PLAYERS,
      // 遊戲進行中新加入者成為觀戰者
      canJoinAsPlayer: joinable,
      spectatorCanUpgrade: joinable,

      buildGameState(roomId) {
        const game = getGame(roomId);
        return game ? { ...L.buildView(game, null), hostId: kit.hostOf(roomId), serverNow: Date.now(), names: game.names } : null;
      },

      onPlayerJoined(socket, roomId) {
        kit.ensureGame(roomId);
        socket.emit('gt:catalog', L.catalog());
        pushState(roomId);
      },

      onSpectatorUpgraded(socket, roomId) {
        pushState(roomId);
      },

      onPlayerLeft(roomId, playerId, reason) {
        const game = getGame(roomId);
        if (!game) return;
        // 斷線：座位保留，時間到由伺服器代選；其他人都準備好了就不用等他
        if (reason === 'disconnect') {
          checkReady(roomId, game);
          return pushState(roomId);
        }
        handleLeft(roomId, playerId);
      },
    },

    actions: {
      // 加入後索取型錄與自己的視圖（觀戰者不會觸發 onPlayerJoined）
      sync: { allowSpectator: true, run({ socket, roomId }) {
        socket.emit('gt:catalog', L.catalog());
        pushState(roomId);
      } },

      // 切換要看的地圖：任何在房間裡的人都可以，觀戰者也一樣
      watch: { allowSpectator: true, run({ socket, roomId }, { targetId }) {
        socket.data.gtWatch = targetId;
        kit.emitState(socket, roomId);
      } },

      'set-options': { host: true, run({ roomId, game }, { options }) {
        if (game.phase !== 'waiting') throw new L.GameError('BAD_PHASE', '遊戲開始後不能改設定');
        const { damageTest, ...allowed } = options ?? {}; // 傷害測試是遊戲設計的一部分，不開放玩家關閉
        game.options = L.resolveOptions({ ...game.options, ...allowed });
        pushState(roomId);
      } },

      start: { host: true, run({ roomId, game }) {
        L.startGame(game, roomPlayers(roomId).map(p => p.id), { now: Date.now() });
        // 環形接力的假人區域：名字用「電腦 N」（N 是區號）
        game.playerIds.forEach((id, i) => { if (game.players[id].bot) game.names[id] = `電腦 ${i + 1}`; });
        kit.setRoomStatus(roomId, 'playing');
        notice(roomId, `本局地圖：${game.board.mapName}`);
        scheduleBuild(roomId, game);
        pushState(roomId);
      } },

      place: playerAction(({ playerId, game }, { slot, x, y }) => L.requestPlace(game, playerId, slot, x, y)),
      // 合作迷宮的建造者：移動、指派施工／拆除、取消目前的工作
      move: playerAction(({ playerId, game }, { x, y }) => L.moveBuilder(game, playerId, x, y)),
      build: playerAction(({ playerId, game }, { slot, x, y }) => L.buildAt(game, playerId, slot, x, y)),
      demolish: playerAction(({ playerId, game }, { towerId }) => L.demolishAt(game, playerId, towerId)),
      'cancel-job': playerAction(({ playerId, game }) => L.cancelJobCommand(game, playerId)),
      keep: playerAction(({ playerId, game }, { towerId }) => L.keepGem(game, playerId, towerId)),
      merge: playerAction(({ playerId, game }, { towerId }) => L.mergeGem(game, playerId, towerId)),
      combine: playerAction(({ roomId, playerId, game }, { recipeId, towerId }) => {
        const tower = L.combine(game, playerId, recipeId, towerId);
        const msg = L.combineNotice(game, playerId, tower);
        if (msg) notice(roomId, msg);
      }),
      'upgrade-quality': playerAction(({ playerId, game }) => L.upgradeQuality(game, playerId)),
      reroll: playerAction(({ playerId, game }) => L.rerollGems(game, playerId)),
      wish: playerAction(({ playerId, game }, { category, stacks }) => L.makeWish(game, playerId, { category, stacks })),
      research: playerAction(({ playerId, game }, { track }) => L.upgradeResearch(game, playerId, track)),
      'buy-life': playerAction(({ playerId, game }) => L.buyLife(game, playerId)),
      'remove-stone': playerAction(({ playerId, game }, { towerId }) => L.removeStone(game, playerId, towerId)),
      skill: playerAction(({ playerId, game }, { skill }) => L.castSkill(game, playerId, skill)),
      undo: playerAction(({ playerId, game }) => L.undo(game, playerId)),
      swap: playerAction(({ playerId, game }, { towerId, stoneId }) => L.swapWithStone(game, playerId, towerId, stoneId)),

      ready({ roomId, game, playerId }) {
        L.setReady(game, playerId);
        checkReady(roomId, game);
        pushState(roomId);
      },

      'set-speed': { host: true, run({ roomId, game }, { speed }) {
        L.setSpeed(game, speed);
        pushState(roomId);
      } },

      'set-paused'({ roomId, game }, { paused }) {
        L.setPaused(game, paused, { now: Date.now() });
        if (game.phase === 'build') {
          if (game.paused) clearTimers(game);
          else scheduleBuild(roomId, game);
        }
        pushState(roomId);
      },

      // 開發／測試：環形接力直接放出繞全圈的首領，限房主（單人遊戲的玩家就是房主）
      'boss-wave': { host: true, run({ roomId, game }) {
        L.startBossWave(game);
        launchWave(roomId, game);
      } },

      'finish-now': { host: true, run({ roomId, game }) {
        // 走 closeFinished：同樣會通知觀戰者可以加入下一局（finishNow 設了 aborted，不會寫排行榜）
        L.finishNow(game);
        closeFinished(roomId, game);
      } },

      restart: { host: true, run({ roomId, game }) {
        if (game.phase === 'waiting') throw new L.GameError('BAD_PHASE', '已經在大廳了');
        backToLobby(roomId, game, '房主重新開房，回到大廳。');
      } },
    },
  });

  return { games: kit.games }; // 供整合測試調整狀態
}

module.exports = { registerNamespace };
