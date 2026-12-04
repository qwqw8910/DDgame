// 晚餐邀請 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'dinner-invite',
  order: 80, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '晚餐邀請',
    tagline: '你敢拒絕嗎？惡搞邀請',
    description: '邀請 · 選食物 · 分享通行證\n強迫同意的晚餐邀請神器！',
    emoji: '🥺',
    color: 'rose',
    route: '/dinner-invite',
    externalUrl: null,
    status: 'live',
    tags: ['雙人', '美食', '惡搞'],
  },
  routes: [
    { path: '/dinner-invite', name: 'dinner-invite', component: () => import('./pages/DinnerInvitePage.vue') }, // 晚餐邀請選擇器
  ],
}
