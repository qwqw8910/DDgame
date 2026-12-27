'use strict';

// ================================================================
//  月夜村莊（狼人殺）— /werewolf namespace
//
//  房間管理（建立/加入/踢人/重連/觀戰/房主轉移）全部委託給 server/room，
//  共用的推送／錯誤回報／計分／封存清理由 lib/gameNamespace 處理。
//  使用既有的 Supabase rooms / players 表：
//    - rooms.app_id = 'werewolf'，max_players = 固定 12（實際人數 6～12 皆可開局）
//    - players.score = 累計勝場（每局結算後勝方真人玩家 +1）
//  牌桌狀態在記憶體，變動時存檔；server 重啟後接回同一局（lib/gameSnapshots.js）。
//
//  由伺服器擔任法官：每個階段的截止時間存在 game.endsAt，這裡只負責排程計時器、
//  推送各玩家專屬視圖（gameLogic.buildView），以及測試用機器人。觀戰者一律不能操作。
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const L = require('./gameLogic');
const IX = require('./interactions');

// 測試機器人：開發環境預設開啟；正式環境（NODE_ENV=production）預設關閉，可用 WW_DEV_BOTS=1 強制開啟
const DEV_BOTS = process.env.WW_DEV_BOTS === '1' || process.env.NODE_ENV !== 'production';

// 測試機器人的社交動作（比動作、丟東西）：預設關閉，整合測試才不會被打擾；本機試玩用 WW_BOT_FX=1
const BOT_FX = process.env.WW_BOT_FX === '1';

function clearTimer(game) {
  if (game._timer) { clearTimeout(game._timer); game._timer = null; }
}

const pick = (arr, rng = Math.random) => arr[Math.floor(rng() * arr.length)];

function registerNamespace(io, db) {
  const viewOf = (game, playerId) => ({ ...L.buildView(game, playerId), devBots: DEV_BOTS });

  const kit = createGameNamespace(io, db, {
    path: '/werewolf', appId: 'werewolf', prefix: 'ww', tag: 'Werewolf',
    GameError: L.GameError,
    newGame: () => ({ ...L.createLobby(), _timer: null, _botKey: null, _scored: false }),
    disposeGame: clearTimer,
    snapshot: { version: 1, omit: ['_ix'], resume }, // _ix = 互動動作的冷卻時間，一直在變也不用留
    // 觀戰者只有公開資訊
    viewFor: (roomId, game, socket) => viewOf(game, socket.data.isSpectator ? null : socket.data.playerId),
  });
  const { pushState, roomPlayers, getGame } = kit;

  function armTimer(roomId, game) {
    clearTimer(game);
    if (!game.endsAt || game.phase === 'lobby' || game.phase === 'finished') return;
    game._timer = setTimeout(() => onTimeout(roomId, game), Math.max(0, game.endsAt - Date.now()));
    game._timer.unref();
  }

  // 伺服器重啟後接回：重排計時器，讓機器人重新安排這一步的動作
  function resume(roomId, game) {
    game.endsAt = kit.graceDeadline(game.endsAt);
    game._botKey = null;
    armTimer(roomId, game);
    if (DEV_BOTS) driveBots(roomId, game);
  }

  // ── 狀態變動後的共同收尾：重排計時器 → 推送 → 計分 → 機器人 ───────
  function afterChange(roomId, game) {
    armTimer(roomId, game);
    if (game.phase === 'finished' && !game._scored) {
      game._scored = true;
      kit.setRoomStatus(roomId, 'waiting');
      kit.awardScores(roomId, game.winnerIds).catch(err => console.error('[Werewolf score]', err.message));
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
    kit.setRoomStatus(roomId, 'waiting');
    pushState(roomId);
    kit.offerSeatToSpectators(roomId);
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
      if (BOT_FX && cur.step === 'wolves') {
        const wait = Math.max(0, (game.night?.startsAt ?? 0) - Date.now()) + 600; // 等入夜倒數結束才送（倒數中會被丟棄）
        const t = setTimeout(() => {
          if (getGame(roomId) !== game || botKey(game) !== key) return;
          for (const w of bots.filter(x => x.role === 'wolf')) ixRelay(roomId, game, w.id, 'emote', { name: pick(['nod', 'shake']) }, [w.id]);
        }, wait);
        t.unref();
      }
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
      if (BOT_FX) { // 測試用：機器人也會比動作、偶爾丟東西，方便單人試玩看到互動
        const b = pick(bots.filter(x => x.alive));
        const tgt = pick(alive.filter(x => b && x.id !== b.id));
        if (b && tgt) {
          ixRelay(roomId, game, b.id, 'emote', { name: pick(['raise', 'laugh', 'shrug', 'slam']) }, [b.id]);
          if (Math.random() < 0.5) ixRelay(roomId, game, b.id, 'throw', { item: pick(['tomato', 'slipper', 'flower']), target: tgt.id }, [b.id]);
        }
      }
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

  // 互動事件轉發。觀戰者在框架層就被擋掉；這裡只把「房內玩家」目前連線的 socket 當收件候選。
  // extraIds：測試機器人（沒有 socket）當寄件者時，要讓它通過「寄件者必須是玩家」的檢查
  function ixRelay(roomId, game, playerId, kind, payload, extraIds = []) {
    const sockets = kit.socketsInRoom(roomId).filter(s => !s.data.isSpectator);
    const out = IX.dispatch(game, playerId, kind, payload, [...sockets.map(s => s.data.playerId), ...extraIds]);
    if (!out) return;
    if (kind === 'ghost-chat') { // 留最近 60 則：重連（buildView 的 me.ghostChat）才不會漏訊息
      out.event.id = game._ghostSeq = (game._ghostSeq ?? 0) + 1;
      game.ghostChat.push({ id: out.event.id, from: playerId, text: out.event.text, at: out.event.at });
      if (game.ghostChat.length > L.GHOST_CHAT_CAP) game.ghostChat.splice(0, game.ghostChat.length - L.GHOST_CHAT_CAP);
    }
    const to = new Set(out.to);
    for (const s of sockets) {
      if (!to.has(s.data.playerId)) continue;
      (kind === 'head' ? s.volatile : s).emit('ww:ix', out.event); // 轉頭網路塞住就丟掉舊資料
    }
  }
  const ixAction = kind => ({ roomId, game, playerId }, payload) => ixRelay(roomId, game, playerId, kind, payload);

  const inLobby = (roomId) => {
    const game = getGame(roomId);
    return !game || game.phase === 'lobby';
  };

  kit.register({
    hooks: {
      minPlayers: L.MIN_PLAYERS,
      // 遊戲進行中不能加入，改為觀戰
      canJoinAsPlayer: inLobby,
      spectatorCanUpgrade: inLobby,
      canRename: inLobby, // 身分要保密：遊戲中改名會混淆大家

      // room:join-ack 帶的遊戲狀態（觀戰者只會收到這份，所以直接給公開視圖）
      buildGameState(roomId) {
        const game = getGame(roomId);
        return game ? viewOf(game, null) : null;
      },

      onPlayerLeft(roomId, playerId, reason) {
        const game = getGame(roomId);
        if (!game) return;

        // 斷線：座位保留，逾時行動視為放棄；重連後補發視圖
        if (reason === 'disconnect') return pushState(roomId);

        // 大廳裡離開 / 被踢：釋放角色外觀，讓別人可以選
        if (game.phase === 'lobby') L.removeLook(game, playerId);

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
    },

    actions: {
      // 重新取得最新視圖（切回前景 / 重連後）；觀戰者也可以，只回給自己
      sync: { allowSpectator: true, run: ({ socket, roomId }) => kit.emitState(socket, roomId) },

      // 房主調整設定（僅大廳）
      settings: { host: '只有房主可以調整設定', run({ roomId, game }, { roomId: _r, ...patch }) {
        L.setSettings(game, patch);
        pushState(roomId);
      } },

      // 角色外觀（僅大廳、觀戰者不能送）：撞到別人的組合時自動換顏色
      look({ roomId, game, playerId }, { animal, color }) {
        L.setLook(game, playerId, { animal, color });
        pushState(roomId);
      },

      // 3D 營火互動（轉頭、動作、丟東西、添柴、幽靈頻道）：不存狀態、不走 pushState，
      // 依 IX.interactionAudience 對「每個收件 socket」個別發送，絕不整房廣播（防洩密規則見 interactions.js）
      head: ixAction('head'),
      emote: ixAction('emote'),
      throw: ixAction('throw'),
      fuel: ixAction('fuel'),
      'ghost-chat': ixAction('ghost-chat'),

      // 測試機器人（僅開發環境）
      bots({ roomId, game, playerId }, { size }) {
        if (!DEV_BOTS) throw new L.GameError('FORBIDDEN', '機器人僅限開發環境');
        if (!kit.isHost(roomId, playerId)) throw new L.GameError('FORBIDDEN', '只有房主可以加入機器人');
        if (size) L.addBots(game, Number(size), roomPlayers(roomId).length);
        else L.removeBots(game);
        pushState(roomId);
      },

      // 開始遊戲（房主）
      start: { host: '只有房主可以開始遊戲', run({ roomId, game }) {
        const humans = roomPlayers(roomId).map(p => ({ id: p.id, nickname: p.nickname }));
        L.startGame(game, humans);
        game._scored = false;
        game._botKey = null;
        kit.setRoomStatus(roomId, 'playing');
        afterChange(roomId, game);
      } },

      // 看完身份牌
      'confirm-role'({ roomId, game, playerId }) {
        L.confirmRole(game, playerId);
        afterChange(roomId, game);
      },

      // 搗亂者：發牌階段指定對象與台詞
      'set-prank'({ roomId, game, playerId }, { targetId, text }) {
        L.setPrank(game, playerId, { targetId, text });
        afterChange(roomId, game);
      },

      // 夜晚行動（守衛 / 狼人提名 / 女巫 / 預言家）
      'night-act'({ roomId, game, playerId }, { target, save, poison, skip }) {
        L.nightAct(game, playerId, { target, save, poison, skip });
        pushState(roomId);
      },

      // 夜間預測小遊戲：只回給本人，不廣播（避免從封包得知誰在預測）
      guess({ socket, roomId, game, playerId }, { target }) {
        L.nightGuess(game, playerId, target ?? null);
        kit.emitState(socket, roomId);
      },

      // 搗亂者表態（滿意 / 不滿意）：全場公告，所以推給所有人
      'prank-verdict'({ roomId, game, playerId }, { verdict }) {
        L.prankVerdict(game, playerId, verdict);
        pushState(roomId);
      },

      // 狼人夜間頻道
      'wolf-chat'({ roomId, game, playerId }, { text }) {
        L.wolfChat(game, playerId, text);
        pushState(roomId);
      },

      // 發言者提早結束
      'speak-end'({ roomId, game, playerId }) {
        L.endSpeech(game, playerId);
        afterChange(roomId, game);
      },

      'lastwords-end'({ roomId, game, playerId }) {
        L.endLastWords(game, playerId);
        afterChange(roomId, game);
      },

      'hunter-shoot'({ roomId, game, playerId }, { target }) {
        L.hunterShoot(game, playerId, target ?? null);
        afterChange(roomId, game);
      },

      // 投票（可改票，直到所有人投完或時間到）
      vote({ roomId, game, playerId }, { target }) {
        L.castVote(game, playerId, target ?? 'abstain');
        afterChange(roomId, game);
      },

      // 再來一局（房主）→ 回大廳
      again: { host: '只有房主可以重新開局', run({ roomId, game }) {
        if (game.phase !== 'finished') return;
        backToLobby(roomId, game);
      } },
    },
  });
  return kit; // 整合測試要直接檢視 / 操作 game 狀態
}

module.exports = { registerNamespace };
