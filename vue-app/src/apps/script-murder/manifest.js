// 劇本殺 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'script-murder',
  order: 55, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '劇本殺',
    tagline: '每個人都有秘密，每個人都可能說謊',
    description: '多幕推進 · 搜證 · 推理\n輪流發言，線上就能玩！',
    emoji: '🕵️',
    color: 'purple',
    route: '/script-murder',
    externalUrl: null,
    status: 'beta',
    tags: ['多人', '遊戲', '推理'],
  },
  party: { room: 'script-murder-room', min: 5, max: 6 }, // 5 人本；第 6 人當主持人
  routes: [
    { path: '/script-murder', name: 'script-murder', component: () => import('./pages/ScriptMurderLobbyPage.vue'), meta: { autoUpdate: true } }, // 劇本殺 入口
    { path: '/script-murder/room', name: 'script-murder-room', component: () => import('./pages/ScriptMurderRoomPage.vue') }, // 劇本殺 房間
  ],
}
