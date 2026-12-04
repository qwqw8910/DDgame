// 爬樓梯抽籤 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'ladder',
  order: 110, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '爬樓梯抽籤',
    tagline: '遇到岔路就轉彎，人人有配對',
    description: '設定 · 選人 · 爬樓梯\n阿彌陀籤動畫抽籤！',
    emoji: '🪜',
    color: 'cyan',
    route: '/ladder',
    externalUrl: null,
    status: 'live',
    tags: ['個人', '抽籤', '動畫'],
  },
  routes: [
    { path: '/ladder', name: 'ladder', component: () => import('./pages/LadderPage.vue') }, // 爬樓梯抽籤
    { path: '/ladder/result', name: 'ladder-result', component: () => import('./pages/LadderResultPage.vue') }, // 爬樓梯抽籤：私人結果連結
    { path: '/ladder/verify', name: 'ladder-verify', component: () => import('./pages/LadderVerifyPage.vue') }, // 爬樓梯抽籤：驗證清單
  ],
}
