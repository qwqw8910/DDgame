// 話題產生器 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'topic-generator',
  order: 30, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '話題產生器',
    tagline: '不知道說什麼？讓命運決定',
    description: '選分類 · 轉動 · 抽題\n打開話匣子的神器！',
    emoji: '💬',
    color: 'rose',
    route: '/topic-generator',
    externalUrl: null,
    status: 'live',
    tags: ['多人', '話題', '聊天'],
  },
  routes: [
    { path: '/topic-generator', name: 'topic-generator', component: () => import('./pages/TopicGeneratorPage.vue') }, // 話題產生器
  ],
}
