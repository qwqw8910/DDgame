// 今晚吃什麼 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'dinner-picker',
  order: 20, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '今晚吃什麼',
    tagline: '今晚吃什麼，讓命運說了算',
    description: '定位 · 拉霸 · 抽籤\n附近餐廳隨機命運決定！',
    emoji: '🎰',
    color: 'orange',
    route: '/dinner-picker',
    externalUrl: null,
    status: 'live',
    tags: ['單人', '美食', '定位'],
  },
  routes: [
    { path: '/dinner-picker', name: 'dinner-picker', component: () => import('./pages/DinnerPickerPage.vue') }, // 今晚吃什麼
  ],
}
