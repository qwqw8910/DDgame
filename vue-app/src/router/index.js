import { createRouter, createWebHashHistory } from 'vue-router'
// 路由由各 App 的 manifest.js 提供（apps/<id>/manifest.js），彙整在 apps/registry.js
import { routes } from '../apps/registry.js'

const router = createRouter({
  // Hash mode：GitHub Pages 不需要 server 端設定，直接可用
  history: createWebHashHistory(),
  routes,
})

// 部署新版後舊 chunk 檔名已不存在：動態 import 失敗時整頁重新載入到目標路由，拿到新版 index
// （只重載一次；離線等重載也救不了的情況不要無限迴圈）
const CHUNK_RELOAD_KEY = 'chunk-reload-at'
router.onError((err, to) => {
  if (!/Failed to fetch dynamically imported module|Importing a module script failed/i.test(err?.message ?? '')) return
  let last = 0
  try { last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY)) || 0 } catch { /* storage unavailable */ }
  if (Date.now() - last < 10000) return
  try { sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now())) } catch { /* storage unavailable */ }
  window.location.hash = to.fullPath
  window.location.reload()
})

export default router
