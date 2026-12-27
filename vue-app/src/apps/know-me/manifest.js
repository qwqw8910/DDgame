// 懂我再說 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'know-me',
  order: 10, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '懂我再說',
    tagline: '多人互動猜測遊戲',
    description: '選擇 · 猜測 · 揭曉\n看看朋友有多了解你！',
    emoji: '🎭',
    color: 'purple',
    route: '/game',
    externalUrl: null,
    status: 'live',
    tags: ['多人', '遊戲'],
  },
  party: { room: 'room', min: 2, max: 12 },
  routes: [
    // 題庫管理：知道網址才能到，不登記進首頁
    { path: '/admin', name: 'admin', component: () => import('./pages/AdminPage.vue') },
    { path: '/game', name: 'home', component: () => import('./pages/IndexPage.vue'), meta: { autoUpdate: true } }, // 懂我再說
    { path: '/room', name: 'room', component: () => import('./pages/RoomPage.vue') }, // 遊戲房間
  ],
}
