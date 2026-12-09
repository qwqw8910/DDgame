// 入口首頁 — App 清單；匯總於 src/apps/registry.js
// 首頁直接打包進主 bundle（靜態 import）；其他 App 的頁面依路由拆 chunk，進到該遊戲才下載
import PortalPage from './pages/PortalPage.vue'

export default {
  id: 'portal',
  tool: null,
  routes: [
    { path: '/', name: 'portal', component: PortalPage, meta: { autoUpdate: true } },
  ],
}
