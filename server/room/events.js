'use strict';

// ================================================================
//  統一房間模組 — 事件名稱與錯誤碼
//  唯一來源是 server/protocol/room.json（前端 useRoom.js 也從同一份讀取），
//  這裡攤平成 { ROOM_CREATE, ..., ERR_ROOM_FULL, ... } 給後端使用。
//  新增事件或錯誤碼請改 JSON，不要在這裡或前端硬寫字串。
// ================================================================

const { events, errors } = require('../protocol/room.json');

module.exports = Object.freeze({ ...events, ...errors });
