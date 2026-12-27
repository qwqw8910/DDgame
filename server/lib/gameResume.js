'use strict';

// 遊戲 namespace 的存檔接線：什麼時候存、存什麼、重啟後怎麼放回記憶體。
// 由 gameNamespace.js 使用；讀寫資料表在 gameSnapshots.js，等人重連在 room/restore.js。

const { createSnapshots, timing } = require('./gameSnapshots');

// 這些 hooks 會改遊戲狀態，做完就存檔；後面是 roomId 在第幾個參數
const TOUCHING = { onPlayerJoined: 1, onSpectatorUpgraded: 1, onPlayerLeft: 0, onPlayerRenamed: 0, onHostChanged: 0 };

const graceDeadline = at => (at ? Math.max(at, Date.now() + timing.resumeMinMs) : at);

/**
 * @param {object} db
 * @param {object} spec      createGameNamespace 的 spec（snapshot 沒填就什麼都不做）
 * @param {object} games     roomId → 遊戲狀態（與 gameNamespace 共用同一個物件）
 * @param {object} room      { entryOf, roomPlayers, socketsInRoom, onlinePlayerIds, setRoomStatus, pushState, adoptNewer }
 */
function createGameResume(db, spec, games, room) {
  const { appId, tag, snapshot, newGame, viewFor, disposeGame } = spec;
  if (!snapshot) return { touch() {}, forget() {}, wrapHooks: hooks => hooks };

  const omitted = new Set(snapshot.omit);
  const snapshots = createSnapshots(db, {
    appId, tag,
    hasSockets: roomId => room.socketsInRoom(roomId).length > 0,
    onConflict: roomId => room.adoptNewer(roomId)?.catch(err => console.error(`[${tag}] 接回較新的進度`, err.message)),
    capture(roomId) {
      const game = games[roomId];
      const info = room.entryOf(roomId)?.room;
      if (!game || !info) return null;
      return {
        v: snapshot.version,
        status: info.status,
        hostId: info.host_player_id,
        online: [...new Set(room.onlinePlayerIds(roomId))],
        game: Object.fromEntries(Object.entries(game).filter(([key]) => !omitted.has(key))),
      };
    },
  });
  const { touch } = snapshots;
  const usable = saved => (saved?.v === snapshot.version ? saved : null);

  // 把存檔放回記憶體。內容對不上（程式或劇本改版）就放棄，讓房間從大廳重新開始
  function restore(roomId, saved, hooks) {
    if (games[roomId]) disposeGame?.(games[roomId]);
    const game = games[roomId] = Object.assign(newGame(roomId), saved.game);
    try {
      // 先試著組出每個人的畫面，組不出來就是不能用
      hooks.buildGameState?.(roomId);
      for (const p of room.roomPlayers(roomId)) {
        viewFor?.(roomId, game, { data: { roomId, playerId: p.id }, handshake: { auth: {} } });
      }
      snapshot.resume?.(roomId, game);
      room.pushState(roomId);
      console.log(`[${tag}] 接回房間 ${roomId} 的進度`);
    } catch (err) {
      console.error(`[${tag}] 房間 ${roomId} 的存檔無法使用，回到大廳`, err);
      disposeGame?.(game);
      delete games[roomId];
      room.setRoomStatus(roomId, 'waiting');
    }
  }

  // 傳給 room 模組的 hooks：原本的加上自動存檔，再加上讀存檔用的三個
  function wrapHooks(hooks) {
    const out = { ...hooks };
    for (const [name, at] of Object.entries(TOUCHING)) {
      if (hooks[name]) out[name] = (...args) => { const r = hooks[name](...args); touch(args[at]); return r; };
    }
    // 房號屬於別的遊戲時不必讀（room 模組會擋下）
    out.loadSaved = async (roomId, info) => ((info.app_id || '') === appId ? usable(await snapshots.load(roomId)) : null);
    out.loadNewer = async roomId => usable(await snapshots.loadNewer(roomId));
    out.onRestored = (roomId, saved) => restore(roomId, saved, hooks);
    return out;
  }

  const forget = roomId => snapshots.remove(roomId).catch(err => console.error(`[${tag}] 刪除存檔`, err.message));

  return { touch, forget, wrapHooks };
}

module.exports = { createGameResume, graceDeadline };
