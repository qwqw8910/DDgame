// 點格棋 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'dots-boxes',
  order: 140, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '點格棋',
    tagline: '輪流畫線，圍成一格就是你的',
    description: '雙人 · 對戰 · 策略\n4×4／5×5，普通與進階計分！',
    emoji: '🔲',
    color: 'blue',
    route: '/dots-boxes',
    externalUrl: null,
    status: 'live',
    tags: ['雙人', '遊戲', '策略'],
  },
  party: { room: 'dots-boxes-room', min: 2, max: 2 },
  routes: [
    { path: '/dots-boxes', name: 'dots-boxes', component: () => import('./pages/DotsBoxesLobbyPage.vue'), meta: { autoUpdate: true } }, // 點格棋 入口
    { path: '/dots-boxes/room', name: 'dots-boxes-room', component: () => import('./pages/DotsBoxesRoomPage.vue') }, // 點格棋 房間
  ],
}
