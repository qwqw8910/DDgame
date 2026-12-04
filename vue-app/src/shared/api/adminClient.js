// ================================================================
//  管理 API 共用請求（後端 lib/adminAuth.js：x-admin-password header）
//  用法：const request = createAdminRequest('/api/km/admin')
//        await request(password, 'GET', '/questions')
// ================================================================
import { SERVER_URL } from './config.js'

export function createAdminRequest(basePath) {
  return async function adminRequest(password, method, path, body) {
    const res = await fetch(`${SERVER_URL}${basePath}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-admin-password': password,
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const err = new Error(data.error ?? `請求失敗（${res.status}）`)
      err.status = res.status
      throw err
    }
    return data
  }
}
