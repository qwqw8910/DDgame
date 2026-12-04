// ================================================================
//  懂我再說 — 題庫管理 API（後端 server/know-me/admin.js）
//  所有讀寫都經過後端，前端只持有管理密碼（存在記憶體，重整即消失）。
// ================================================================
import { createAdminRequest } from '@/shared/api/adminClient.js'

const request = createAdminRequest('/api/km/admin')

export const questionAdmin = {
  login: (pw) => request(pw, 'POST', '/login'),
  list: (pw) => request(pw, 'GET', '/questions').then(d => d.questions),
  create: (pw, fields) => request(pw, 'POST', '/questions', fields).then(d => d.question),
  update: (pw, id, fields) => request(pw, 'PATCH', `/questions/${encodeURIComponent(id)}`, fields),
  remove: (pw, id) => request(pw, 'DELETE', `/questions/${encodeURIComponent(id)}`),
  // { inserts, updates, deletes: [id] } → { inserted, updated, deleted, errors }
  batch: (pw, ops) => request(pw, 'POST', '/questions/batch', ops),
}
