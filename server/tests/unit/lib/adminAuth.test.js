// ================================================================
//  管理 API 驗證 — 來源 IP 與錯誤次數限制
//  執行（在 server/ 下）：node --test tests/unit/lib/adminAuth.test.js
// ================================================================
'use strict';

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { createAdminGuard, clientIp } = require('../../../lib/adminAuth');

const ENV = 'TEST_ADMIN_PASSWORD';
beforeEach(() => { process.env[ENV] = 'right'; });
afterEach(() => { delete process.env[ENV]; });

const makeReq = (headers = {}, remoteAddress = '10.0.0.1') => ({
  headers, socket: { remoteAddress }, get: name => headers[name.toLowerCase()],
});

// 回傳 HTTP 狀態碼；通過驗證時回 200
function call(guard, headers, remoteAddress) {
  let status = 200;
  const res = { status(code) { status = code; return this; }, json() { return this; } };
  guard(makeReq(headers, remoteAddress), res, () => {});
  return status;
}

test('clientIp：用 Cloudflare 寫入的來源 IP，不採信 X-Forwarded-For', () => {
  assert.equal(clientIp(makeReq({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '9.9.9.9, 1.1.1.1' })), '1.1.1.1');
  assert.equal(clientIp(makeReq({ 'x-forwarded-for': '9.9.9.9' })), '10.0.0.1');
  assert.equal(clientIp(makeReq()), '10.0.0.1');
});

test('錯 10 次後鎖定；每次換 X-Forwarded-For 也繞不過', () => {
  const guard = createAdminGuard({ envNames: [ENV] });
  const attempt = (i, password) => call(guard, {
    'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': `9.9.9.${i}, 1.1.1.1`, 'x-admin-password': password,
  });
  for (let i = 0; i < 10; i++) assert.equal(attempt(i, 'wrong'), 401);
  assert.equal(attempt(10, 'wrong'), 429);
  assert.equal(attempt(11, 'right'), 429, '鎖定期間密碼正確也不放行');
});

test('一個 IP 被鎖定不影響其他 IP', () => {
  const guard = createAdminGuard({ envNames: [ENV] });
  for (let i = 0; i < 11; i++) call(guard, { 'cf-connecting-ip': '1.1.1.1', 'x-admin-password': 'wrong' });
  assert.equal(call(guard, { 'cf-connecting-ip': '2.2.2.2', 'x-admin-password': 'right' }), 200);
});
