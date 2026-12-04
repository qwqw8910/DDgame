'use strict';

// ================================================================
//  懂我再說 — 題庫管理 API（/api/km/admin）
//
//  原本管理頁要使用者在瀏覽器貼上 Supabase service_role key 直接寫資料庫；
//  改成由後端代為讀寫，前端只需要管理密碼（x-admin-password header）。
//  密碼：環境變數 KM_ADMIN_PASSWORD；未設定時沿用 CS_ADMIN_PASSWORD；都沒設則停用（503）。
// ================================================================

const express = require('express');
const { createAdminGuard } = require('../lib/adminAuth');

const MAX_TOPIC   = 40;
const MAX_OPTION  = 200;
const MAX_TITLE   = 200;
const MAX_AUTHOR  = 40;
const MAX_BATCH   = 3000;
const INSERT_CHUNK = 100;
const UPSERT_CHUNK = 200;

const requireAdmin = createAdminGuard({ envNames: ['KM_ADMIN_PASSWORD', 'CS_ADMIN_PASSWORD'], label: '懂我再說題庫管理' });

class InputError extends Error {}

function text(raw, max, field, { required = false } = {}) {
  const v = String(raw ?? '').trim();
  if (required && !v) throw new InputError(`缺少${field}`);
  if ([...v].length > max) throw new InputError(`${field}超過 ${max} 字`);
  return v;
}

function cleanId(raw) {
  const id = String(raw ?? '').trim();
  if (!id || id.length > 64) throw new InputError('題目 id 格式錯誤');
  return id;
}

// 前端送來的一題 → 資料表欄位（空的 title / author 存 null，與舊版管理頁一致）
function cleanQuestion(raw = {}) {
  return {
    topic_id: text(raw.topic_id, MAX_TOPIC, '主題', { required: true }),
    option_a: text(raw.option_a, MAX_OPTION, '選項 A', { required: true }),
    option_b: text(raw.option_b, MAX_OPTION, '選項 B', { required: true }),
    title:    text(raw.title, MAX_TITLE, '標題') || null,
    author:   text(raw.author, MAX_AUTHOR, '出題者') || null,
  };
}

const chunk = (arr, size) => Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, (i + 1) * size));

function createAdminRouter(db) {
  const router = express.Router();
  router.use(requireAdmin);

  const wrap = fn => async (req, res) => {
    try { await fn(req, res); }
    catch (err) {
      if (err instanceof InputError) return res.status(400).json({ error: err.message });
      console.error('[KM admin]', err);
      res.status(500).json({ error: err?.message ?? '伺服器錯誤' });
    }
  };

  // 驗證密碼
  router.post('/login', (_, res) => res.json({ ok: true }));

  router.get('/questions', wrap(async (_, res) => {
    const { data, error } = await db.from('questions').select('*').order('topic_id');
    if (error) throw error;
    res.json({ questions: data ?? [] });
  }));

  router.post('/questions', wrap(async (req, res) => {
    const { data, error } = await db.from('questions').insert(cleanQuestion(req.body)).select().single();
    if (error) throw error;
    res.json({ question: data });
  }));

  router.patch('/questions/:id', wrap(async (req, res) => {
    const { error } = await db.from('questions').update(cleanQuestion(req.body)).eq('id', cleanId(req.params.id));
    if (error) throw error;
    res.json({ ok: true });
  }));

  router.delete('/questions/:id', wrap(async (req, res) => {
    const { error } = await db.from('questions').delete().eq('id', cleanId(req.params.id));
    if (error) throw error;
    res.json({ ok: true });
  }));

  // CSV 批次：{ inserts: [...], updates: [{ id, ... }], deletes: [id, ...] }
  // 每一批各自寫入，某批失敗不影響其他批；回傳成功筆數與錯誤訊息
  router.post('/questions/batch', wrap(async (req, res) => {
    const { inserts = [], updates = [], deletes = [] } = req.body ?? {};
    if (![inserts, updates, deletes].every(Array.isArray)) throw new InputError('資料格式錯誤');
    if (inserts.length + updates.length + deletes.length > MAX_BATCH) throw new InputError(`一次最多 ${MAX_BATCH} 筆`);

    // 先全部驗證，格式有錯就整批不寫
    const ins = inserts.map((r, i) => {
      try {
        const q = cleanQuestion(r);
        return r.id ? { id: cleanId(r.id), ...q } : q;
      } catch (err) { throw new InputError(`新增第 ${i + 1} 筆：${err.message}`); }
    });
    const ups = updates.map((r, i) => {
      try { return { id: cleanId(r.id), ...cleanQuestion(r) }; }
      catch (err) { throw new InputError(`修改第 ${i + 1} 筆：${err.message}`); }
    });
    const dels = deletes.map(cleanId);

    let inserted = 0, updated = 0, deleted = 0;
    const errors = [];
    for (const batch of chunk(ins, INSERT_CHUNK)) {
      const { error } = await db.from('questions').insert(batch);
      if (error) errors.push('新增失敗: ' + error.message);
      else inserted += batch.length;
    }
    for (const batch of chunk(ups, UPSERT_CHUNK)) {
      const { error } = await db.from('questions').upsert(batch, { onConflict: 'id' });
      if (error) errors.push('修改失敗: ' + error.message);
      else updated += batch.length;
    }
    if (dels.length) {
      const { error } = await db.from('questions').delete().in('id', dels);
      if (error) errors.push('刪除失敗: ' + error.message);
      else deleted = dels.length;
    }
    res.json({ inserted, updated, deleted, errors });
  }));

  return router;
}

module.exports = { createAdminRouter, cleanQuestion, InputError };
