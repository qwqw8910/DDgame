// 步步為營 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'quoridor',
  order: 150, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '步步為營',
    tagline: '搶先走到對面，也能放擋板拉長對手的路',
    description: '2～4 人 · 對戰 · 策略\n9×9 棋盤，跳棋與擋板！',
    emoji: '🧱',
    color: 'blue',
    route: '/quoridor',
    externalUrl: null,
    status: 'beta',
    tags: ['多人', '遊戲', '策略'],
  },
  party: { room: 'quoridor-room', min: 2, max: 4, counts: [2, 4] },
  routes: [
    { path: '/quoridor', name: 'quoridor', component: () => import('./pages/QuoridorLobbyPage.vue'), meta: { autoUpdate: true } }, // 步步為營 入口
    { path: '/quoridor/room', name: 'quoridor-room', component: () => import('./pages/QuoridorRoomPage.vue') }, // 步步為營 房間
  ],
}
