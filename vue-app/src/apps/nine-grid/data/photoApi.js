import { SERVER_URL } from '@/shared/api/config.js'
import { createAdminRequest } from '@/shared/api/adminClient.js'
import { getGalleryKey } from './galleryKey.js'

// 自己的照片（後端 server/nine-grid/routes.js）
async function request(method, path, body) {
  let res
  try {
    res = await fetch(`${SERVER_URL}/api/nine-grid/photos${path}`, { method, body, headers: { 'x-gallery-key': getGalleryKey() } })
  } catch { throw new Error('連不上伺服器，請再試一次') }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `請求失敗（${res.status}）`)
  return data
}

export const fetchMyPhotos = () => request('GET', '/mine').then(d => d.items)
export const deleteMyPhoto = id => request('DELETE', `/${id}`)
export function uploadPhoto({ full, thumb }) {
  const form = new FormData()
  form.set('full', full, 'full.webp')
  form.set('thumb', thumb, 'thumb.webp')
  return request('POST', '', form).then(d => d.item)
}

// 站長管理：列出、刪除所有人的照片
const admin = createAdminRequest('/api/nine-grid/admin')
export const fetchAllPhotos = (password, { oldest, cursor }) =>
  admin(password, 'GET', `/photos?${new URLSearchParams({ order: oldest ? 'old' : 'new', cursor: cursor ?? '' })}`)
export const deletePhotos = (password, ids) => admin(password, 'DELETE', '/photos', { ids })
