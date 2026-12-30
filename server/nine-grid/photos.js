'use strict';

// ================================================================
//  照片資料存取：Supabase 資料表 nine_grid_photos ＋ 私有 bucket nine-grid（欄位見 docs/nine-grid-spec.md 第 7 節）
//
//  圖片由瀏覽器拿簽好的短效網址直接向 Supabase 下載，不經過這台伺服器（Render 流量是全部遊戲共用的）。
//  owner_id = 圖庫鑰匙的雜湊；鑰匙本身不寫進 DB、log 或廣播。
// ================================================================

const crypto = require('crypto');
const { GameError } = require('../lib/gameError');
const { photo: LIMITS } = require('./config');

const TABLE = 'nine_grid_photos';
const BUCKET = 'nine-grid';
const URL_SECONDS = 2 * 60 * 60;
const MAX_TOTAL = 25_000;
const COLUMNS = 'id, owner_id, path, thumb_path, bytes, created_at, played_at';

const ownerIdOf = key => (typeof key === 'string' && key.length >= 16 && key.length <= 100
  ? crypto.createHash('sha256').update(`nine-grid:${key}`).digest('hex') : null);

const isWebp = b => b.length > 16 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';

function createPhotoStore(db) {
  const files = () => db.storage.from(BUCKET);
  // Supabase 用回傳值帶錯誤，不會丟例外
  async function run(query) {
    const res = await query;
    if (res.error) throw new Error(`[NineGrid photos] ${res.error.message}`);
    return res;
  }
  const rows = async query => (await run(query)).data ?? [];
  const count = async query => (await run(query)).count ?? 0;
  const table = () => db.from(TABLE);
  const head = () => table().select('id', { count: 'exact', head: true });

  async function add(ownerId, full, thumb) {
    if (!isWebp(full) || !isWebp(thumb) || full.length + thumb.length > LIMITS.maxBytes) {
      throw new GameError('BAD_PHOTO', '這張圖片的格式或大小不對');
    }
    const [mine, total] = await Promise.all([count(head().eq('owner_id', ownerId)), count(head())]);
    if (mine >= LIMITS.perOwner) throw new GameError('TOO_MANY', `每人最多 ${LIMITS.perOwner} 張，先刪掉幾張再上傳`);
    if (total >= MAX_TOTAL) throw new GameError('FULL', '圖片空間滿了，暫時不能上傳');

    const id = crypto.randomUUID();
    const row = { id, owner_id: ownerId, path: `${id}.webp`, thumb_path: `${id}.t.webp`, bytes: full.length + thumb.length, created_at: new Date().toISOString(), played_at: null };
    const options = { contentType: 'image/webp', cacheControl: '86400' };
    try {
      await run(files().upload(row.path, full, options));
      await run(files().upload(row.thumb_path, thumb, options));
      await run(table().insert(row));
    } catch (err) {
      await files().remove([row.path, row.thumb_path]); // 不留下沒有資料的檔案
      throw err;
    }
    return row;
  }

  // 新的在前（oldest = true 時舊的在前）；before／after 是另一張照片的 created_at
  function list({ owners, before, after, oldest = false, limit = LIMITS.pageSize }) {
    let q = table().select(COLUMNS);
    if (owners) q = q.in('owner_id', owners);
    if (before) q = q.lt('created_at', before);
    if (after) q = q.gt('created_at', after);
    return rows(q.order('created_at', { ascending: oldest }).limit(limit));
  }

  const byIds = ids => (ids.length ? rows(table().select(COLUMNS).in('id', ids)) : Promise.resolve([]));

  async function signed(list, field) {
    if (!list.length) return [];
    const { data } = await run(files().createSignedUrls(list.map(r => r[field]), URL_SECONDS));
    return data.map(d => d.signedUrl);
  }

  async function removeRows(list) {
    if (!list.length) return;
    await run(table().delete().in('id', list.map(r => r.id)));
    await run(files().remove(list.flatMap(r => [r.path, r.thumb_path])));
  }

  return {
    add, list, byIds, signed, removeRows,
    async markPlayed(id) { await run(table().update({ played_at: new Date().toISOString() }).eq('id', id)); },
    async stats() {
      const [row] = await rows(db.rpc('nine_grid_photo_stats'));
      return { total: Number(row?.total ?? 0), bytes: Number(row?.bytes ?? 0) };
    },
  };
}

module.exports = { createPhotoStore, ownerIdOf, isWebp };
