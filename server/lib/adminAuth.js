'use strict';

// ================================================================
//  管理 API 共用驗證：x-admin-password header 比對環境變數
//
//  - 比對用 sha256 + timingSafeEqual，避免時序攻擊
//  - 每個 IP 15 分鐘內最多錯 10 次，超過回 429
//  - 環境變數都沒設定時回 503（該管理功能停用）
//
//  用法：router.use(createAdminGuard({ envNames: ['KM_ADMIN_PASSWORD', 'CS_ADMIN_PASSWORD'], label: '題庫管理' }))
//  envNames 依序取第一個有值的，方便新功能沿用既有密碼。
// ================================================================

const crypto = require('crypto');

const FAIL_WINDOW_MS = 15 * 60 * 1000;
const FAIL_LIMIT     = 10;

// 正式環境的路徑是 使用者 → Cloudflare → Render → 本程式。
// CF-Connecting-IP 由 Cloudflare 寫入真正的來源 IP。
// 不讀 X-Forwarded-For：Render 只會往後追加，最左邊的值客戶端可以自己填，每次換一個就能繞過次數限制。
// 沒有 Cloudflare 時（本機開發）用連線本身的位址。
function clientIp(req) {
  return (req.headers['cf-connecting-ip'] ?? '').trim() || req.socket.remoteAddress;
}

const sha256 = s => crypto.createHash('sha256').update(String(s)).digest();

function createAdminGuard({ envNames, label = '管理功能' }) {
  const failures = new Map(); // ip → { count, resetAt }
  const expected = () => envNames.map(n => process.env[n]).find(Boolean);

  return function requireAdmin(req, res, next) {
    const secret = expected();
    if (!secret) {
      return res.status(503).json({ error: `${label}尚未啟用（伺服器未設定 ${envNames[0]}）` });
    }

    const ip  = clientIp(req);
    const now = Date.now();
    let f = failures.get(ip);
    if (f && f.resetAt < now) { failures.delete(ip); f = null; }
    if (f && f.count >= FAIL_LIMIT) {
      return res.status(429).json({ error: '密碼錯誤次數過多，請 15 分鐘後再試' });
    }

    if (!crypto.timingSafeEqual(sha256(req.get('x-admin-password') ?? ''), sha256(secret))) {
      failures.set(ip, { count: (f?.count ?? 0) + 1, resetAt: f?.resetAt ?? now + FAIL_WINDOW_MS });
      return res.status(401).json({ error: '密碼錯誤' });
    }
    failures.delete(ip);
    next();
  };
}

module.exports = { createAdminGuard, clientIp };
