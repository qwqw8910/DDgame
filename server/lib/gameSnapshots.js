'use strict';

// ================================================================
//  遊戲進度存檔：伺服器重啟、部署、休眠後接回同一局
//
//  遊戲狀態平常只在記憶體。狀態有變動時（touch）稍後存一份到 game_snapshots，
//  關機前（SIGTERM）再存一次；下次有人進這個房間時讀回來。
//  建表：sql/004_game_snapshots.sql。還沒建表時只提醒一次，遊戲照常，只是不能接回。
//
//  - state 存 JSON 字串而不是 jsonb：jsonb 會重排欄位順序，字串原樣存取
//  - 內容沒變就不寫；同一房間的寫入依序進行，不會被較慢的舊寫入蓋掉
//  - 部署時新舊伺服器會短暫並存（見 room/restore.js），大部分人還在舊的那台，以它為準：
//    剛啟動的伺服器、或房裡已經沒人的那台，只有存檔仍是自己上次看到的那一份才寫入；
//    別台已經存了新的就不蓋掉，改成接回那一份（onConflict）
// ================================================================

const crypto = require('crypto');

const TABLE = 'game_snapshots';

// 以可變物件匯出，讓測試可以縮短時間
const timing = {
  saveDelayMs: 1000,                // 狀態變動後多久存檔（期間的變動合併成一次）
  maxAgeMs:    24 * 60 * 60 * 1000, // 超過就不接回，啟動時順便清掉
  handoverMs:  5 * 60 * 1000,       // 啟動後多久內要留意舊伺服器剛存的進度
  resumeMinMs: 30 * 1000,           // 接回進度後，目前這一步至少還有多少時間
};

const managers = new Set(); // 每個遊戲 namespace 一個

const isMissingTable = error => error.code === '42P01' || error.code === 'PGRST205';
// 計時器不能存（也不該存）；讀回時由 newGame() 的預設值補上
const dropTimers = (_key, v) => (v && typeof v === 'object' && typeof v.hasRef === 'function' ? undefined : v);

/**
 * @param {object} db
 * @param {object} spec
 * @param {string} spec.appId
 * @param {string} spec.tag       log 前綴
 * @param {(roomId: string) => object|null} spec.capture   要存的內容；沒有遊戲回 null
 * @param {(roomId: string) => boolean} spec.hasSockets    房裡現在有沒有人連著
 * @param {(roomId: string) => void} [spec.onConflict]     要存檔時發現別台伺服器存了更新的進度
 */
function createSnapshots(db, { appId, tag, capture, hasSockets, onConflict = () => {} }) {
  const instance = crypto.randomUUID(); // 這次啟動的識別，用來分辨存檔是誰寫的
  const startedAt = Date.now();
  const rooms = new Map(); // roomId → { timer, queue, last, seen }；seen = 資料庫裡那一份是誰、何時寫的
  let enabled = true;

  const inHandover = () => Date.now() - startedAt <= timing.handoverMs;
  const versionOf = row => ({ instance: row.instance, saved_at: row.saved_at });

  function recordOf(roomId) {
    if (!rooms.has(roomId)) rooms.set(roomId, { timer: null, queue: Promise.resolve(), last: null, seen: null });
    return rooms.get(roomId);
  }

  function report(action, error) {
    if (!isMissingTable(error)) return console.error(`[${tag}] ${action}`, error.message);
    if (enabled) console.warn(`[${tag}] 還沒建立 ${TABLE} 資料表，重啟後無法接回進度。請執行 server/sql/004_game_snapshots.sql`);
    enabled = false;
  }

  // 只在資料庫裡仍是 seen 那一份時才寫入；回傳 { error } 或 { skipped: true }
  async function writeIfUnchanged(roomId, rec, row, connected) {
    if (rec.seen) {
      const { data, error } = await db.from(TABLE).update(row)
        .eq('room_id', roomId).eq('instance', rec.seen.instance).eq('saved_at', rec.seen.saved_at).select('room_id');
      if (error || data.length) return { error };
    }
    if (!connected) return { skipped: true };
    const { error } = await db.from(TABLE).insert(row); // 還沒有存檔
    if (error?.code !== '23505') return { error };
    onConflict(roomId);
    return { skipped: true };
  }

  // force：關機前的最後一次，房裡還有人就一定要寫進去
  async function write(roomId, rec, force) {
    try {
      const connected = hasSockets(roomId);
      const snap = enabled && capture(roomId);
      if (!snap) return;
      const state = JSON.stringify(snap, dropTimers);
      if (state === rec.last) return;

      const row = { room_id: roomId, app_id: appId, instance, saved_at: Date.now(), state };
      const { error, skipped } = connected && (force || !inHandover())
        ? await db.from(TABLE).upsert(row, { onConflict: 'room_id' })
        : await writeIfUnchanged(roomId, rec, row, connected);
      if (error) return report('存檔失敗', error);
      if (skipped) return;
      rec.last = state;
      rec.seen = versionOf(row);
    } catch (err) {
      report('存檔失敗', err);
    }
  }

  function save(roomId, force = false) {
    const rec = recordOf(roomId);
    clearTimeout(rec.timer);
    rec.timer = null;
    rec.queue = rec.queue.then(() => write(roomId, rec, force));
    return rec.queue;
  }

  // 狀態可能變了：稍後存檔
  function touch(roomId) {
    if (!enabled) return;
    const rec = recordOf(roomId);
    if (rec.timer) return;
    rec.timer = setTimeout(() => save(roomId), timing.saveDelayMs);
    rec.timer.unref();
  }

  async function read(roomId) {
    if (!enabled) return null;
    const { data, error } = await db.from(TABLE).select('*').eq('room_id', roomId).maybeSingle();
    if (error) { report('讀取存檔失敗', error); return null; }
    return data;
  }

  // 記下看過這一份，並取出內容；別的遊戲的、過期的回 null
  function open(roomId, row) {
    recordOf(roomId).seen = versionOf(row);
    const usable = row.app_id === appId && Date.now() - row.saved_at <= timing.maxAgeMs;
    return usable ? JSON.parse(row.state) : null;
  }

  // 房間從 DB 載入時
  async function load(roomId) {
    const row = await read(roomId);
    return row ? open(roomId, row) : null;
  }

  // 房間已在記憶體：剛啟動的這段時間內，如果舊伺服器存了還沒看過的進度就回傳它
  async function loadNewer(roomId) {
    if (!inHandover()) return null;
    const row = await read(roomId);
    if (!row) return null;
    const rec = recordOf(roomId);
    const { seen } = rec;
    if (row.instance === instance) { // 自己寫的（可能寫入成功但沒收到回應）：之後接著這一份存
      rec.seen = versionOf(row);
      return null;
    }
    if (seen && seen.instance === row.instance && seen.saved_at === row.saved_at) return null;
    return open(roomId, row);
  }

  // 房間結束
  async function remove(roomId) {
    const rec = rooms.get(roomId);
    clearTimeout(rec?.timer);
    rooms.delete(roomId);
    if (!enabled) return;
    const { error } = await db.from(TABLE).delete().eq('room_id', roomId);
    if (error) report('刪除存檔失敗', error);
  }

  // 關機前：把每個房間存完就不再寫入
  async function flush() {
    await Promise.all([...rooms].map(([roomId, rec]) => {
      if (hasSockets(roomId)) rec.last = null; // 大家還在這台：就算內容沒變也重寫，確定這份是最新的
      return save(roomId, true);
    }));
    enabled = false;
  }

  const manager = { touch, load, loadNewer, remove, flush };
  managers.add(manager);
  return manager;
}

const flushAll = () => Promise.all([...managers].map(m => m.flush()));

// 啟動時清掉過期的存檔（房間沒有正常封存就會留下來）
async function removeExpired(db) {
  const { error } = await db.from(TABLE).delete().lt('saved_at', Date.now() - timing.maxAgeMs);
  if (error && !isMissingTable(error)) console.error('[Snapshots] 清理過期存檔失敗', error.message);
}

module.exports = { createSnapshots, flushAll, removeExpired, timing, managers };
