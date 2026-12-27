// 默契字囊團 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'character-storm',
  order: 40, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '默契字囊團',
    tagline: '看穿符號，才能讀懂默契',
    description: '多人提示 · 字元代換 · 協力猜題',
    emoji: '🔡',
    color: 'cyan',
    route: '/character-storm',
    externalUrl: null,
    status: 'live',
    tags: ['多人', '遊戲', '文字'],
  },
  party: { room: 'character-storm-room', min: 2, max: 16 },
  routes: [
    { path: '/character-storm', name: 'character-storm', component: () => import('./pages/CharacterStormLobbyPage.vue'), meta: { autoUpdate: true } }, // 默契字囊團 入口
    { path: '/character-storm/room', name: 'character-storm-room', component: () => import('./pages/CharacterStormRoomPage.vue') }, // 默契字囊團 房間
  ],
}
