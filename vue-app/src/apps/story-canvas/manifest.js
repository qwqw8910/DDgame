// 故事關係圖 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'story-canvas',
  order: 100, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '故事關係圖',
    tagline: '拖拉節點，畫出你的故事',
    description: '關係 · 情節 · 展示\n視覺化說故事的白板工具！',
    emoji: '🗺️',
    color: 'purple',
    route: '/story-canvas',
    externalUrl: null,
    status: 'live',
    tags: ['個人', '創作', '視覺化'],
  },
  routes: [
    { path: '/story-canvas', name: 'story-canvas', component: () => import('./pages/StoryCanvasPage.vue') }, // 故事關係圖
  ],
}
