// 月夜村莊 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'werewolf',
  order: 60, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '月夜村莊',
    tagline: '天黑請閉眼，狼人就在村裡',
    description: '狼人殺 · 系統當法官 · 6/9/12 人\n公開討論請進 Discord',
    emoji: '🐺',
    color: 'cyan',
    route: '/werewolf',
    externalUrl: null,
    status: 'beta',
    tags: ['多人', '遊戲', '推理'],
  },
  party: { room: 'werewolf-room', min: 6, max: 12 },
  routes: [
    { path: '/werewolf', name: 'werewolf', component: () => import('./pages/WerewolfLobbyPage.vue'), meta: { autoUpdate: true } }, // 月夜村莊（狼人殺）入口
    { path: '/werewolf/room', name: 'werewolf-room', component: () => import('./pages/WerewolfRoomPage.vue') }, // 月夜村莊 房間
  ],
}
