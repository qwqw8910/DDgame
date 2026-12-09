// 分帳 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'split-bill',
  order: 120, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '分帳',
    tagline: '誰先付、誰欠誰，自動算',
    description: '記帳 · 分攤 · 簡化債務\n不用註冊，同名即同人！',
    emoji: '💸',
    color: 'cyan',
    route: '/split-bill',
    externalUrl: null,
    status: 'live',
    tags: ['多人', '記帳', '旅遊'],
  },
  routes: [
    { path: '/split-bill', name: 'split-bill', component: () => import('./pages/SplitBillLobbyPage.vue'), meta: { autoUpdate: true } }, // 分帳 入口
    { path: '/split-bill/room', name: 'split-bill-room', component: () => import('./pages/SplitBillRoomPage.vue') }, // 分帳 房間
  ],
}
