// ================================================================
//  甜甜的小秘密 — Socket.io 遊戲後端伺服器（入口）
//  架構：Express + Socket.io + Supabase (service_role) + 統一房間模組
//  本檔只負責：環境變數、Express / Socket.io 初始化、載入遊戲註冊表、啟動。
//  遊戲邏輯都在各自資料夾（know-me/、werewolf/、…），共用模組在 room/ 與 lib/。
// ================================================================

'use strict';

require('dotenv').config();

const express   = require('express');
const cors      = require('cors');
const http      = require('http');
const { Server } = require('socket.io');
const { createClient } = require('@supabase/supabase-js');
const { CONNECTION_STATE_RECOVERY } = require('./room');
const { flushAll, removeExpired } = require('./lib/gameSnapshots');
const { installProcessGuard } = require('./lib/processGuard');

// ── 環境變數檢查 ──────────────────────────────────────────────
const {
  SUPABASE_URL,
  SUPABASE_SERVICE_KEY,
  CORS_ORIGIN = 'http://localhost:5500',
  PORT        = 3000,
} = process.env;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('[ERROR] 缺少 SUPABASE_URL 或 SUPABASE_SERVICE_KEY，請設定 .env');
  process.exit(1);
}

// ── Supabase 客戶端（service_role，繞過 RLS）─────────────────
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false },
});

// ── Express + Socket.io 初始化 ────────────────────────────────
const app    = express();
const server = http.createServer(app);

const allowedOrigins = CORS_ORIGIN.split(',').map(o => o.trim());

const io = new Server(server, {
  cors: {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      cb(new Error(`CORS blocked: ${origin}`));
    },
    methods: ['GET', 'POST'],
  },
  pingTimeout:  30000,
  maxHttpBufferSize: 1e5, // 單一封包上限 100KB（預設 1MB）；遊戲事件都很小，避免被灌大封包
  pingInterval: 10000,
  connectionStateRecovery: CONNECTION_STATE_RECOVERY,
});

app.get('/health', (_, res) => res.json({ status: 'ok', ts: Date.now() }));

// ── 管理 API：CSV 批次匯入資料量較大，獨立的 body 上限（要掛在通用 /api parser 之前）──
app.use('/api/km/admin', cors({ origin: allowedOrigins }), express.json({ limit: '2mb' }),
  require('./know-me/admin').createAdminRouter(db));

// ── HTTP API：CORS 與 JSON body（供 GitHub Pages 前端呼叫）──────
app.use('/api', cors({ origin: allowedOrigins }), express.json({ limit: '100kb' }));

// ================================================================
//  遊戲註冊表
//  每個遊戲一個資料夾，匯出 registerNamespace(io, db)；需要 HTTP API 的另外提供 routes(app, ctx)。
//  新增遊戲：建資料夾 → 在這裡加一行。namespace 共用樣板見 lib/gameNamespace.js。
// ================================================================

const GAMES = [
  // 懂我再說（預設 namespace '/'）
  { name: '懂我再說',       dir: './know-me' },
  // 默契字囊團：namespace 回傳 refreshThemes，題庫管理改動後要刷新
  { name: '默契字囊團',     dir: './character-storm', routes(app, ns) {
      const { listThemes } = require('./character-storm/themeStore');
      app.get('/api/cs/themes', async (_, res) => {
        try {
          res.json({ themes: await listThemes(db) });
        } catch (err) {
          res.status(500).json({ themes: [], error: err.message });
        }
      });
      app.use('/api/cs/admin', require('./character-storm/admin').createAdminRouter(db, ns.refreshThemes));
    } },
  { name: '山中別館殺人事件', dir: './mountain-lodge' },
  { name: '月夜村莊',       dir: './werewolf' },
  { name: '同詞相遇',       dir: './same-word' },
  { name: '點格棋',         dir: './dots-boxes' },
  { name: '步步為營',       dir: './quoridor' },
  { name: '甜點守衛戰',     dir: './gem-td', routes(app) {
      app.use('/api/gem-td', require('./gem-td/leaderboard').createRouter(db));
    } },
  { name: '分帳',           dir: './split-bill' },
  { name: '劇本殺',         dir: './script-murder' },
  { name: '九宮格失控修復', dir: './nine-grid', routes(app, ns) {
      app.use('/api/nine-grid', require('./nine-grid/routes').createRouter(ns.store, { onAdded: ns.onPhotoAdded }));
    } },
];

for (const game of GAMES) {
  const ns = require(game.dir).registerNamespace(io, db) ?? {};
  game.routes?.(app, ns);
}

// ================================================================
//  啟動伺服器
// ================================================================

server.listen(PORT, () => {
  console.log(`✅ 遊戲伺服器運行中：http://localhost:${PORT}（${GAMES.length} 款遊戲）`);
  console.log(`   CORS 允許來源：${allowedOrigins.join(', ')}`);
  installProcessGuard({ flush: flushAll }); // 啟動成功後才裝：啟動階段的錯誤要直接結束
  removeExpired(db);
});
