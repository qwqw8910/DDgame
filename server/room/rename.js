'use strict';

// ================================================================
//  房間裡改名：換暱稱不換人，分數、房主、座位都留著
//
//  遊戲有設 hooks.canRename 才開放；身分要保密的遊戲只在等待室回傳 true，
//  否則中途可以換成別人剛用過的名字來混淆大家。
//  結果用 ack 回給本人（顯示在輸入框下方），其他人收到 room:players-updated。
// ================================================================

const EV = require('./events');

/**
 * @param {object} deps
 * @param {(roomId: string) => boolean} deps.canRename       現在能不能改名
 * @param {(roomId, playerId, nickname) => void} [deps.onRenamed]  改好之後通知遊戲
 * @param {import('./RoomCache')} deps.roomCache
 * @param {(nickname: any) => boolean} deps.validNickname
 * @param {(roomId, playerId, nickname) => void} deps.save   寫入 DB（不等它完成）
 */
function createRename({ canRename, onRenamed, roomCache, validNickname, broadcast, save }) {
  const fail = (code, message) => ({ ok: false, code, message });

  // 從檢查到寫進快取都不能有 await：兩個人同時搶同一個名字，後到的才會看到已經被用了
  function apply({ roomId, playerId } = {}, input) {
    const entry = roomId ? roomCache.getEntry(roomId) : null;
    const me = entry?.players.find(p => p.id === playerId);
    if (!me) return fail(EV.ERR_FORBIDDEN, '只有房裡的玩家可以改名');
    if (!canRename(roomId)) return fail(EV.ERR_FORBIDDEN, '遊戲進行中不能改名，回到等待室再改');
    if (!validNickname(input)) return fail(EV.ERR_BAD_PAYLOAD, '暱稱格式不正確');

    const nickname = input.trim();
    if (nickname === me.nickname) return { ok: true, nickname };
    if ([...entry.players, ...entry.spectators].some(p => p.id !== playerId && p.nickname === nickname)) {
      return fail(EV.ERR_NICKNAME_TAKEN, '此暱稱已被使用，請換一個！');
    }

    const before = me.nickname;
    roomCache.updatePlayer(roomId, playerId, { nickname });
    broadcast(roomId, EV.ROOM_PLAYERS_UPDATED, { players: roomCache.getPlayers(roomId) });
    save(roomId, playerId, nickname);
    console.log(`[Room] 改名 ${roomId}: ${before} → ${nickname}`);
    try {
      onRenamed?.(roomId, playerId, nickname);
    } catch (err) {
      console.error('[Room:rename]', err); // 名字已經改好了，遊戲畫面下次推送時會跟上
    }
    return { ok: true, nickname };
  }

  /** room:rename：{ nickname }，ack 收到 { ok, nickname } 或 { ok: false, code, message } */
  return function rename(socket, payload, ack) {
    const result = apply(socket.data, payload.nickname);
    if (typeof ack === 'function') ack(result);
  };
}

module.exports = { createRename };
