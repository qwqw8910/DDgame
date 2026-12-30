'use strict';

// ================================================================
//  九宮格失控修復 — 事件轉接（/nine-grid namespace）；規格 docs/nine-grid-spec.md
//
//  房間管理交給 server/room，共用推送由 lib/gameNamespace 處理；規則在 gameLogic.js（純函式）。
//  ng:state 只放小東西。題目（ng:board）與筆跡（ng:cells）分開送，各送一次；
//  前端發現缺哪一格時用 ng:load 補拿（重連、觀戰者）。
//  進度不存檔：筆跡太大，每次變動都存會吃掉 Render 的流量，伺服器重啟就回大廳。
// ================================================================

const { createGameNamespace } = require('../lib/gameNamespace');
const L = require('./gameLogic');
const C = require('./config');
const { createPhotoStore } = require('./photos');
const { createGallery, drawWords } = require('./gallery');

const CELL_ID = /^(C|T|R|B|L|TL|TR|BR|BL|S[0-7])$/;

function clearTimers(game) {
  clearTimeout(game._timer);
  game._timer = null;
}

function withTimeout(promise) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('讀圖片太久')), C.PHOTO_WAIT_MS); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

function registerNamespace(io, db) {
  const kit = createGameNamespace(io, db, {
    path: '/nine-grid', appId: 'nine-grid', prefix: 'ng', tag: 'NineGrid',
    GameError: L.GameError,
    // gameId 從現在的時間起算：伺服器重啟後不會和上一場重複，前端不會拿舊草稿來用
    newGame: () => ({ ...L.createGame(), gameId: Date.now(), names: {}, _timer: null }),
    disposeGame: clearTimers,
    viewFor: (roomId, game, socket) => ({
      ...L.buildView(game, socket.data.playerId),
      names: game.names,
      hostId: kit.hostOf(roomId),
    }),
  });
  const { getGame, pushState, notice } = kit;
  const store = createPhotoStore(db);
  const gallery = createGallery(kit, store);
  const starting = new Set(); // 正在讀照片、還沒開始的房間

  // ── 題目與筆跡 ───────────────────────────────────────────────
  const boardOf = game => ({
    gameId: game.gameId,
    topics: game.images.map(({ topic: t }) => (t.type === 'photo' ? { type: 'photo', url: t.url, owner: t.owner } : t)),
  });
  const cellsOf = (game, image, ids) => ({
    gameId: game.gameId, image, layout: game.images[image]?.layout, // 前端要知道怎麼切才畫得出來
    cells: Object.fromEntries(ids.flatMap(id => (game.images[image]?.cells[id] ? [[id, game.images[image].cells[id].ops]] : []))),
  });

  // ── 計時與推進 ───────────────────────────────────────────────
  function schedule(roomId, game) {
    clearTimers(game);
    if (L.isIdle(game)) return;
    const at = game.endsAt + (L.isDrawing(game) ? C.SUBMIT_GRACE_MS : 0);
    game._timer = setTimeout(() => { if (getGame(roomId) === game) step(roomId, game); }, Math.max(0, at - Date.now()));
    game._timer.unref?.();
  }

  // 進到下一步：先送新筆跡，再送狀態，前端開始下一輪時殘邊已經在手上
  function step(roomId, game) {
    try {
      const images = game.images.length;
      const drawn = L.advance(game, { now: Date.now(), online: kit.onlinePlayerIds(roomId) });
      if (game.images.length !== images) kit.ns.to(roomId).emit('ng:board', boardOf(game));
      if (drawn.length) kit.ns.to(roomId).emit('ng:cells', cellsOf(game, game.imageIndex, drawn));
      if (game.phase === 'reveal') markPlayed(game);
      if (game.phase === 'finished') finish(roomId);
    } catch (err) {
      console.error('[NineGrid step]', err);
      return backToLobby(roomId, game, '遊戲發生錯誤，回到大廳。');
    }
    schedule(roomId, game);
    pushState(roomId);
  }

  function markPlayed(game) {
    const { topic } = L.currentImage(game);
    if (topic.type === 'photo') store.markPlayed(topic.photoId).catch(err => console.error(err.message));
  }

  // 有人送出、投票或斷線後：不用再等就往下走；只差斷線的人時縮短等待
  function settle(roomId, game) {
    const online = L.isDrawing(game) ? kit.onlinePlayerIds(roomId) : kit.socketsInRoom(roomId).map(s => s.data.playerId);
    if (L.isStepDone(game, online)) {
      if (!L.isDrawing(game) || !L.hasMissing(game)) return step(roomId, game);
      const soon = Date.now() + C.OFFLINE_GRACE_MS;
      if (game.endsAt > soon) { game.endsAt = soon; schedule(roomId, game); }
    }
    pushState(roomId);
  }

  function finish(roomId) {
    kit.setRoomStatus(roomId, 'waiting');
    kit.offerSeatToSpectators(roomId);
  }

  function backToLobby(roomId, game, message) {
    clearTimers(game);
    L.resetGame(game);
    finish(roomId);
    if (message) notice(roomId, message);
    pushState(roomId);
  }

  async function start(roomId, game) {
    if (!L.isIdle(game)) throw new L.GameError('BAD_PHASE', '遊戲已經開始了');
    if (starting.has(roomId)) return;
    starting.add(roomId);
    try {
      const photos = await withTimeout(gallery.pickPhotos(roomId, game.options, kit.roomPlayers(roomId).length)).catch((err) => {
        console.error('[NineGrid start]', err.message);
        if (game.options.mode === 'pick' && game.options.photoIds.length) notice(roomId, '圖片讀不到，這場改用文字題目。');
        return [];
      });
      if (getGame(roomId) !== game) return;
      // 讀照片的時候可能有人進出，人數以現在為準
      const ids = kit.roomPlayers(roomId).map(p => p.id);
      const topics = [...photos.slice(0, ids.length), ...drawWords(Math.max(0, ids.length - photos.length))];
      L.startGame(game, ids, topics, { now: Date.now() });
      kit.setRoomStatus(roomId, 'playing');
      kit.ns.to(roomId).emit('ng:board', boardOf(game));
      schedule(roomId, game);
      pushState(roomId);
    } finally { starting.delete(roomId); }
  }

  const idle = roomId => !getGame(roomId) || (L.isIdle(getGame(roomId)) && !starting.has(roomId));

  kit.register({
    hooks: {
      minPlayers: C.minPlayers,
      maxPlayers: C.maxPlayers,
      isWaiting: idle,
      canJoinAsPlayer: idle, // 遊戲開始後才進房的人觀戰
      spectatorCanUpgrade: idle,

      onPlayerLeft(roomId, playerId, reason) {
        const game = getGame(roomId);
        if (!game) return;
        if (L.isIdle(game)) return pushState(roomId);
        if (reason !== 'disconnect' && L.leavePlayer(game, playerId) < C.minPlayers) {
          return backToLobby(roomId, game, `剩不到 ${C.minPlayers} 人，回到大廳。`);
        }
        settle(roomId, game); // 斷線的人保留位子
      },
    },

    actions: {
      // 只回給自己：重新整理、切回前景、觀戰者加入
      sync: { allowSpectator: true, run: ({ socket, roomId }) => kit.emitState(socket, roomId) },

      // 補拿缺的題目與筆跡
      load: { allowSpectator: true, run({ socket, game }, { board, image, cells }) {
        if (board) socket.emit('ng:board', boardOf(game));
        const ids = (Array.isArray(cells) ? cells : []).filter(id => typeof id === 'string' && CELL_ID.test(id));
        if (ids.length && Number.isInteger(image)) socket.emit('ng:cells', cellsOf(game, image, ids));
      } },

      gallery: { allowSpectator: true, run: ({ socket }, { galleryKey }) => gallery.remember(socket, galleryKey) },

      photos: { host: true, async run({ socket, roomId }, query) {
        try {
          socket.emit('ng:photos', await gallery.page(roomId, query));
        } catch (err) {
          console.error('[NineGrid photos]', err.message);
          socket.emit('ng:photos', { mode: 'error', items: [], more: false });
        }
      } },

      'set-options': { host: true, run({ roomId, game }, { layout, mode, photoIds }) {
        if (!idle(roomId)) throw new L.GameError('BAD_PHASE', '遊戲開始後不能改題目');
        if (layout === 'grid' || layout === 'slices') game.options.layout = layout;
        if (mode === 'random' || mode === 'pick') game.options.mode = mode;
        if (Array.isArray(photoIds)) {
          game.options.photoIds = [...new Set(photoIds)].filter(id => typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id)).slice(0, C.maxPlayers);
        }
        pushState(roomId);
      } },

      start: { host: true, run: ({ roomId, game }) => start(roomId, game) },

      submit({ roomId, game, playerId }, { image, cell, ops }) {
        if (L.submit(game, playerId, { image, cell, ops })) settle(roomId, game);
      },

      // 休息的人寫的說明或名字；揭曉後才送到的名字大家都要看得到
      note({ socket, roomId, game, playerId }, { round, text }) {
        if (!L.writeNote(game, playerId, { round, text })) return;
        if (L.isDrawing(game)) kit.emitState(socket, roomId);
        else pushState(roomId);
      },

      vote: { allowSpectator: true, run({ roomId, game, playerId }, { award, cell }) {
        L.vote(game, playerId, award, cell);
        settle(roomId, game);
      } },

      // 房主跳過揭曉、投票或公布；作畫不能跳
      skip: { host: true, run({ roomId, game }) {
        if (L.isDrawing(game)) throw new L.GameError('BAD_PHASE', '作畫時間不能跳過');
        step(roomId, game);
      } },

      restart: { host: true, run({ roomId, game }) {
        if (game.phase === 'waiting') throw new L.GameError('BAD_PHASE', '已經在大廳了');
        backToLobby(roomId, game, '');
      } },
    },
  });

  return { games: kit.games, store, onPhotoAdded: gallery.announce };
}

module.exports = { registerNamespace };
