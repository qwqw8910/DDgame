// 山中別館殺人事件 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'mountain-lodge',
  order: 50, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '山中別館殺人事件',
    tagline: '殺人魔就在賓客之中',
    description: '傳牌 · 說謊 · 推理\n把最可疑的人關進鍋爐室！',
    emoji: '🏚️',
    color: 'purple',
    route: '/mountain-lodge',
    externalUrl: null,
    status: 'live',
    tags: ['多人', '遊戲', '推理'],
  },
  party: { room: 'mountain-lodge-room', min: 3, max: 6 },
  routes: [
    { path: '/mountain-lodge', name: 'mountain-lodge', component: () => import('./pages/MountainLodgeLobbyPage.vue'), meta: { autoUpdate: true } }, // 山中別館殺人事件 入口
    { path: '/mountain-lodge/room', name: 'mountain-lodge-room', component: () => import('./pages/MountainLodgeRoomPage.vue') }, // 山中別館殺人事件 房間
  ],
}
