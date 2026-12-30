// 九宮格失控修復 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js。規格：docs/nine-grid-spec.md
export default {
  id: 'nine-grid',
  order: 145, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '九宮格失控修復',
    tagline: '一人畫一格，拼起來就歪了',
    description: '多人 · 畫圖 · 接力\n只看得到隔壁的邊邊，把整張圖接完！',
    emoji: '🧩',
    color: 'amber',
    route: '/nine-grid',
    externalUrl: null,
    status: 'beta',
    tags: ['多人', '遊戲', '畫圖'],
  },
  party: { room: 'nine-grid-room', min: 3, max: 8 },
  routes: [
    { path: '/nine-grid', name: 'nine-grid', component: () => import('./pages/NineGridLobbyPage.vue'), meta: { autoUpdate: true } }, // 入口
    { path: '/nine-grid/room', name: 'nine-grid-room', component: () => import('./pages/NineGridRoomPage.vue') }, // 房間
    { path: '/nine-grid/try', name: 'nine-grid-try', component: () => import('./pages/NineGridTryPage.vue') }, // 單機試畫（一支手機輪流）
  ],
}
