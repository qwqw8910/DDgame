'use strict';

// ================================================================
//  伺服器重啟後接回房間
//
//  1. 等人回來：重啟前在線的人都在重連，寬限時間內視為在線。否則第一個連回來的人
//     會讓遊戲以為「在線的人都準備好了」而提早推進。時間到還沒回來的，才當成斷線處理。
//  2. 換版交接：部署新版時新舊伺服器會同時運作約一分鐘，大部分人還在舊的那台，
//     有人重新整理就先到了新的這台。舊的那台結束前會存檔，之後進來的人要改用那份較新的進度。
//
//  存檔的內容與讀寫在 lib/gameSnapshots.js，由 lib/gameNamespace.js 以 hooks 接上。
// ================================================================

const EV = require('./events');

// 以可變物件匯出，讓測試可以縮短時間
const timing = { reconnectGraceMs: 20 * 1000 }; // client 重連間隔最長 10 秒，留兩次機會

function createRestorer({ roomCache, hooks, broadcast, markOffline, isConnected }) {
  const adopting = {}; // roomId → 進行中的交接；同時進房的人等同一次

  function awaitReturn(roomId) {
    const awaiting = roomCache.getEntry(roomId)?.awaiting;
    if (!awaiting?.size) return;
    const t = setTimeout(() => {
      if (roomCache.getEntry(roomId)?.awaiting !== awaiting) return; // 房間已結束，或又接了一次新的進度
      for (const playerId of [...awaiting]) markOffline(roomId, playerId);
    }, timing.reconnectGraceMs);
    t.unref();
  }

  // 房間剛從 DB 載入
  function onLoaded(roomId, saved) {
    if (!saved) return;
    hooks.onRestored?.(roomId, saved);
    awaitReturn(roomId);
  }

  async function adopt(roomId) {
    const saved = await hooks.loadNewer(roomId);
    if (!saved) return;
    await roomCache.addMissingPlayers(roomId);
    const entry = roomCache.getEntry(roomId);
    if (!entry) return;

    const hostBefore = entry.room.host_player_id;
    roomCache.applySaved(roomId, saved, playerId => isConnected(roomId, playerId));
    hooks.onRestored?.(roomId, saved);
    awaitReturn(roomId);

    // 已經在這台的人也要換成新的進度（遊戲視圖由 onRestored 推送）
    const hostNow = entry.room.host_player_id;
    if (hostNow !== hostBefore) broadcast(roomId, EV.ROOM_HOST_CHANGED, { newHostId: hostNow });
    broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: entry.players });
  }

  // 進房前、或存檔時發現別台存了新的（gameSnapshots 的 onConflict）：房間已經在記憶體裡時，換成更新的進度
  function adoptNewer(roomId) {
    if (!hooks.loadNewer || !roomCache.getEntry(roomId)) return undefined;
    adopting[roomId] ??= adopt(roomId).finally(() => { delete adopting[roomId]; });
    return adopting[roomId];
  }

  return { onLoaded, adoptNewer };
}

module.exports = { createRestorer, timing };
