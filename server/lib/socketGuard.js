'use strict';

// ================================================================
//  Socket 入口防護：所有 namespace 的每個事件在進到 handler 前先過這裡
//
//  1. 限流：每條連線一個 token bucket（預設容量 40、每秒補 20），超過就丟掉事件
//     並回一次 room:error（RATE_LIMITED），一秒內不重複提醒。
//  2. 結構檢查：payload 只能是 undefined / 純物件（或 ack callback），
//     字串長度、陣列長度、巢狀深度都有上限；roomId 必須是短字串。
//     不合格的事件直接丟掉並回 BAD_PAYLOAD，handler 不會被呼叫。
//
//  3. 補空資料：沒帶資料或帶 null 的事件一律補成 {}。handler 都用解構取欄位，
//     async handler 解構 undefined 會變成沒人接的 rejection，讓整個程序結束。
//
//  個別欄位的語意（座標範圍、角色是否合法…）仍由各遊戲 gameLogic 驗證；
//  這一層只負責擋掉格式異常與洗事件，讓每個遊戲不用重寫同樣的防呆。
// ================================================================

const EV = require('../room/events');

const DEFAULTS = Object.freeze({
  capacity:     40,    // 短時間最多連發幾個事件
  refillPerSec: 20,    // 平均每秒可送幾個事件
  maxString:    2000,  // 單一字串長度上限
  maxArray:     500,   // 單一陣列長度上限
  maxDepth:     6,     // 物件巢狀深度上限
  maxKeys:      100,   // 單一物件欄位數上限
  maxRoomId:    40,
});

// 純資料檢查：回傳錯誤訊息字串，合格回傳 null
function checkValue(value, limits, depth = 0) {
  if (value === null || value === undefined) return null;
  switch (typeof value) {
    case 'string':
      return value.length > limits.maxString ? '文字太長' : null;
    case 'number':
      return Number.isFinite(value) ? null : '數字格式錯誤';
    case 'boolean':
      return null;
    case 'object':
      break;
    default:
      return '不支援的資料型別';
  }
  if (depth >= limits.maxDepth) return '資料層數太深';
  if (Array.isArray(value)) {
    if (value.length > limits.maxArray) return '資料筆數太多';
    for (const v of value) {
      const err = checkValue(v, limits, depth + 1);
      if (err) return err;
    }
    return null;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return '不支援的資料型別';
  const keys = Object.keys(value);
  if (keys.length > limits.maxKeys) return '欄位太多';
  for (const k of keys) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return '欄位名稱不合法';
    const err = checkValue(value[k], limits, depth + 1);
    if (err) return err;
  }
  return null;
}

// 一個事件的所有參數（最後一個可能是 ack callback）
function checkArgs(args, limits) {
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (typeof a === 'function') {
      if (i !== args.length - 1) return 'callback 位置錯誤';
      continue;
    }
    // 第一個參數必須是物件（或省略）；所有現有事件都用 { roomId, ... } 形式
    if (i === 0 && a !== undefined && a !== null && (typeof a !== 'object' || Array.isArray(a))) {
      return '資料格式錯誤';
    }
    if (i === 0 && a && 'roomId' in a && a.roomId !== undefined) {
      if (typeof a.roomId !== 'string' || !a.roomId || a.roomId.length > limits.maxRoomId) return '房號格式錯誤';
    }
    const err = checkValue(a, limits);
    if (err) return err;
  }
  return null;
}

function createBucket(limits, now = Date.now()) {
  return { tokens: limits.capacity, at: now, warnedAt: 0 };
}

function take(bucket, limits, now = Date.now()) {
  const elapsed = Math.max(0, now - bucket.at) / 1000;
  bucket.tokens = Math.min(limits.capacity, bucket.tokens + elapsed * limits.refillPerSec);
  bucket.at = now;
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}

/**
 * 在單一 socket 上安裝防護（於 namespace 'connection' 時呼叫，必須在事件進來前裝好）。
 * 重複呼叫是安全的：同一條 socket 只會裝一次。
 */
function guardSocket(socket, opts = {}) {
  if (socket.__guarded) return;
  socket.__guarded = true;
  const limits = { ...DEFAULTS, ...opts };
  const bucket = createBucket(limits);

  socket.use((packet, next) => {
    if (packet[1] === undefined || packet[1] === null) packet[1] = {}; // handler 收到的就是這個陣列
    const [event, ...args] = packet;
    const now = Date.now();
    if (!take(bucket, limits, now)) {
      if (now - bucket.warnedAt > 1000) {
        bucket.warnedAt = now;
        socket.emit(EV.ROOM_ERROR, { code: EV.ERR_RATE_LIMITED, message: '操作太頻繁，請稍候再試' });
      }
      return; // 不呼叫 next：事件被丟掉
    }
    const err = checkArgs(args, limits);
    if (err) {
      socket.emit(EV.ROOM_ERROR, { code: EV.ERR_BAD_PAYLOAD, message: `資料不合法：${err}` });
      console.warn(`[Guard] 丟棄 ${socket.nsp.name} ${event}：${err}`);
      return;
    }
    next();
  });
}

module.exports = { guardSocket, checkArgs, checkValue, createBucket, take, GUARD_DEFAULTS: DEFAULTS };
