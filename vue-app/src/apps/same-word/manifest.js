// 同詞相遇 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'same-word',
  order: 130, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '同詞相遇',
    tagline: '同時寫一個詞，看誰跟誰最有默契',
    description: '多人 · 默契 · 揭曉\n每題同時寫詞，想法越一致分數越高！',
    emoji: '💘',
    color: 'rose',
    route: '/same-word',
    externalUrl: null,
    status: 'live',
    tags: ['多人', '遊戲', '默契'],
  },
  party: { room: 'same-word-room', min: 2, max: 12 },
  routes: [
    { path: '/same-word', name: 'same-word', component: () => import('./pages/SameWordLobbyPage.vue'), meta: { autoUpdate: true } }, // 同詞相遇 入口
    { path: '/same-word/room', name: 'same-word-room', component: () => import('./pages/SameWordRoomPage.vue') }, // 同詞相遇 房間
  ],
}
