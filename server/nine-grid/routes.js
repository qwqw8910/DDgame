'use strict';

// ================================================================
//  照片的 HTTP API（/api/nine-grid）；標頭 x-gallery-key 證明是誰的照片
//    POST   /photos        multipart：full、thumb（都是 WebP）
//    GET    /photos/mine
//    DELETE /photos/:id
//  不走 socket：socketGuard 會擋掉二進位資料與長字串。
// ================================================================

const express = require('express');
const { clientIp } = require('../lib/adminAuth');
const { GameError } = require('../lib/gameError');
const { ownerIdOf } = require('./photos');
const { createAdminRouter } = require('./admin');
const { photo: LIMITS } = require('./config');

const HOUR_MS = 60 * 60 * 1000;
const UPLOADS_PER_HOUR = 60;

// 每個 IP 每小時的上傳次數
function createUploadLimit(max = UPLOADS_PER_HOUR) {
  const used = new Map(); // ip → { count, resetAt }
  return function limitUploads(req, res, next) {
    const now = Date.now();
    if (used.size > 5000) for (const [ip, u] of used) if (u.resetAt < now) used.delete(ip);
    const ip = clientIp(req);
    const u = used.get(ip)?.resetAt > now ? used.get(ip) : { count: 0, resetAt: now + HOUR_MS };
    if (u.count >= max) return res.status(429).json({ error: '上傳太多次了，請一小時後再試' });
    used.set(ip, { ...u, count: u.count + 1 });
    next();
  };
}

const STATUS = { BAD_PHOTO: 400, TOO_MANY: 409, FULL: 507, NOT_FOUND: 404 };
const handle = fn => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (err) {
    if (err instanceof GameError) return res.status(STATUS[err.code] ?? 400).json({ error: err.message });
    console.error('[NineGrid photos]', err.message);
    res.status(503).json({ error: '圖片功能暫時不能用，先用文字題目玩吧' });
  }
};

function createRouter(store, { onAdded = () => {} } = {}) {
  const router = express.Router();
  router.use('/admin', createAdminRouter(store, handle));

  router.use('/photos', (req, res, next) => {
    req.ownerId = ownerIdOf(req.get('x-gallery-key'));
    if (!req.ownerId) return res.status(401).json({ error: '缺少圖庫鑰匙' });
    next();
  });

  const toItem = (row, thumb) => ({ id: row.id, thumb, at: row.created_at, played: !!row.played_at });

  router.get('/photos/mine', handle(async (req) => {
    const rows = await store.list({ owners: [req.ownerId], limit: LIMITS.perOwner });
    const urls = await store.signed(rows, 'thumb_path');
    return { items: rows.map((r, i) => toItem(r, urls[i])) };
  }));

  router.post('/photos', createUploadLimit(), express.raw({ type: 'multipart/form-data', limit: LIMITS.maxBytes + 4096 }), handle(async (req) => {
    const form = await new Response(req.body, { headers: { 'content-type': req.get('content-type') } }).formData().catch(() => null);
    const read = async name => (form?.get(name) instanceof Blob ? Buffer.from(await form.get(name).arrayBuffer()) : Buffer.alloc(0));
    const row = await store.add(req.ownerId, await read('full'), await read('thumb'));
    onAdded(req.ownerId);
    const [thumb] = await store.signed([row], 'thumb_path');
    return { item: toItem(row, thumb) };
  }));

  router.delete('/photos/:id', handle(async (req) => {
    const rows = /^[0-9a-f-]{36}$/.test(req.params.id) ? await store.byIds([req.params.id]) : [];
    if (rows[0]?.owner_id !== req.ownerId) throw new GameError('NOT_FOUND', '找不到這張圖片');
    await store.removeRows(rows);
    return { ok: true };
  }));

  // 檔案超過上限時 express.raw 會丟 413
  router.use((err, _req, res, _next) => res.status(err.status ?? 500).json({ error: err.status === 413 ? '圖片太大了' : '上傳失敗，請再試一次' }));
  return router;
}

module.exports = { createRouter };
