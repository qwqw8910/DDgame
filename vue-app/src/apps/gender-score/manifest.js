// 十分男女 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'gender-score',
  order: 90, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '十分男女',
    tagline: '他幾分男？幾分女？',
    description: '抽題 · 評分 · 互評\n給他打個 1–10 分！',
    emoji: '⚤',
    color: 'rose',
    route: '/gender-score',
    externalUrl: null,
    status: 'live',
    tags: ['雙人', '遊戲', '評分'],
  },
  routes: [
    { path: '/gender-score', name: 'gender-score', component: () => import('./pages/GenderScorePage.vue') }, // 十分男女
  ],
}
