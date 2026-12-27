// 甜點守衛戰 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'gem-td',
  order: 70, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '甜點守衛戰',
    tagline: '別讓蟲子搬走蛋糕',
    description: '蓋迷宮 · 合成甜點 · 守住蛋糕\n1～6 人，每人一張地圖的塔防！',
    emoji: '🍰',
    color: 'blue',
    route: '/gem-td',
    externalUrl: null,
    status: 'live',
    tags: ['單人', '多人', '遊戲', '塔防'],
  },
  party: { room: 'gem-td-room', min: 1, max: 6 },
  routes: [
    { path: '/gem-td', name: 'gem-td', component: () => import('./pages/GemTdLobbyPage.vue'), meta: { autoUpdate: true } }, // 寶石塔防 入口
    { path: '/gem-td/room', name: 'gem-td-room', component: () => import('./pages/GemTdRoomPage.vue') }, // 寶石塔防 房間
    { path: '/gem-td/plates', name: 'gem-td-plates', component: () => import('./pages/GemTdPlatesPage.vue') }, // 擺盤模式（單人、離線可玩）
  ],
}
