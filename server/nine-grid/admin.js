'use strict';

// 照片管理（站長用）：列出所有人的照片、刪除。密碼比對見 lib/adminAuth.js

const express = require('express');
const { createAdminGuard } = require('../lib/adminAuth');
const { photo: LIMITS } = require('./config');

const UUID = /^[0-9a-f-]{36}$/;

function createAdminRouter(store, handle) {
  const router = express.Router();
  router.use(createAdminGuard({ envNames: ['NG_ADMIN_PASSWORD', 'CS_ADMIN_PASSWORD'], label: '圖片管理' }));

  // ?order=old 舊的在前；?cursor=最後一張的時間 → 下一頁
  router.get('/photos', handle(async (req) => {
    const oldest = req.query.order === 'old';
    const cursor = typeof req.query.cursor === 'string' && req.query.cursor ? req.query.cursor : undefined;
    const [rows, stats] = await Promise.all([
      store.list({ oldest, ...(oldest ? { after: cursor } : { before: cursor }) }),
      store.stats(),
    ]);
    const urls = await store.signed(rows, 'thumb_path');
    return {
      stats,
      more: rows.length === LIMITS.pageSize,
      items: rows.map((r, i) => ({ id: r.id, thumb: urls[i], at: r.created_at, played: !!r.played_at })),
    };
  }));

  router.delete('/photos', handle(async (req) => {
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).filter(id => typeof id === 'string' && UUID.test(id)).slice(0, 200);
    const rows = await store.byIds(ids);
    await store.removeRows(rows);
    return { deleted: rows.length };
  }));

  return router;
}

module.exports = { createAdminRouter };
