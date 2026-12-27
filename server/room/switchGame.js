'use strict';

// ================================================================
//  換個遊戲：房主選另一款，全房一起搬過去，不用重新發連結
//
//  房間綁定一款遊戲（各自的 namespace），所以搬家 = 在目標遊戲開一間新房，再通知大家過去。
//  先開好、替房主留位子才通知：誰先到都進得去，房主也不會因為晚到而變成觀戰。
//
//  舊房號之後都指向新房間：當時手機鎖著的人、用最初的邀請連結晚到的朋友，進房時會直接被帶過去。
//  指向只放在記憶體；伺服器重啟後，舊房號就只是一間沒人的舊房間。
// ================================================================

const EV = require('./events');

const FORWARD_MS = 12 * 60 * 60 * 1000; // 舊房號指向新房間多久：夠一場聚會用
const openers = new WeakMap();          // Socket.io Server → Map<appId, openRoom>

/**
 * @param {object} deps
 * @param {import('socket.io').Server} deps.server
 * @param {string} deps.appId
 * @param {(room: { roomId, host, maxPlayers, people }) => Promise<void>} deps.openRoom  在這款遊戲開一間等人搬來的房間
 * @param {(roomId: string) => object|null} deps.getEntry   roomCache.getEntry
 * @param {(roomId: string) => boolean} deps.validRoomId
 */
function createGameSwitch({ server, appId, openRoom, getEntry, validRoomId, broadcast, sendError }) {
  if (!openers.has(server)) openers.set(server, new Map());
  openers.get(server).set(appId, openRoom);

  const moved = new Map();   // 舊房號 → { to: { appId, roomId }, at }
  const opening = new Set(); // 正在開新房的舊房號：連點兩下只開一間

  /** 這間房搬去哪裡；沒搬過回傳 null */
  const targetOf = roomId => moved.get(roomId)?.to ?? null;

  function remember(roomId, to) {
    const now = Date.now();
    for (const [id, m] of moved) if (now - m.at > FORWARD_MS) moved.delete(id);
    moved.set(roomId, { to, at: now });
  }

  /** room:switch-game：{ appId 目標遊戲, toRoomId 新房號, maxPlayers } */
  async function switchGame(socket, payload) {
    const { roomId, playerId } = socket.data ?? {};
    const entry = roomId && getEntry(roomId);
    if (!entry || !playerId) return;
    if (entry.room.host_player_id !== playerId) return sendError(socket, EV.ERR_FORBIDDEN, '只有房主可以換遊戲！');

    const already = targetOf(roomId);
    if (already) return socket.emit(EV.ROOM_MOVED, already);
    if (opening.has(roomId)) return;

    const open = payload.appId !== appId && openers.get(server).get(payload.appId);
    if (!open || !validRoomId(payload.toRoomId)) return sendError(socket, EV.ERR_BAD_PAYLOAD, '無法換到這款遊戲');

    opening.add(roomId);
    try {
      const to = { appId: payload.appId, roomId: payload.toRoomId };
      await open({
        roomId: to.roomId,
        host: entry.players.find(p => p.id === playerId),
        maxPlayers: payload.maxPlayers,
        people: entry.players.filter(p => p.is_online).length + entry.spectators.length,
      });
      remember(roomId, to);
      broadcast(roomId, EV.ROOM_MOVED, to);
      console.log(`[Room] 換遊戲 ${appId}/${roomId} → ${to.appId}/${to.roomId}`);
    } catch (err) {
      console.error('[Room:switch-game]', err.message);
      sendError(socket, EV.ERR_CREATE_FAILED, '換遊戲失敗，請再試一次。');
    } finally {
      opening.delete(roomId);
    }
  }

  return { switchGame, targetOf };
}

module.exports = { createGameSwitch };
