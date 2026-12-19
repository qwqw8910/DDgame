// 重力跑者 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
// 規格：docs/gravity-run-spec.md；模擬核心在 server/gravity-run/sim（前端以 @gr-sim 讀取）
export default {
  id: 'gravity-run',
  order: 155, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '重力跑者',
    tagline: '點一下翻轉重力',
    description: '單人無盡 · 同機 2～4 人\n閃過尖刺，看誰活到最後！',
    emoji: '🏃',
    color: 'blue',
    route: '/gravity-run',
    externalUrl: null,
    status: 'beta',
    tags: ['單人', '多人', '遊戲', '跑酷'],
  },
  routes: [
    { path: '/gravity-run', name: 'gravity-run', component: () => import('./pages/GravityRunLobbyPage.vue'), meta: { autoUpdate: true } }, // 入口
    { path: '/gravity-run/solo', name: 'gravity-run-solo', component: () => import('./pages/GravityRunSoloPage.vue') }, // 單人無盡
    { path: '/gravity-run/local', name: 'gravity-run-local', component: () => import('./pages/GravityRunLocalPage.vue') }, // 同機 2～4 人
  ],
}
