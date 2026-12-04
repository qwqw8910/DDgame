// 圖片壓縮 — App 清單（路由與首頁卡片）；匯總於 src/apps/registry.js
export default {
  id: 'webp-compress',
  order: 160, // 首頁排序（小的在前）
  // 首頁卡片；欄位說明見 src/apps/registry.js
  tool: {
    name: '圖片壓縮',
    tagline: '拖進來就壓，圖片不上傳',
    description: 'WebP · JPEG · PNG\n拖圖或資料夾，本機批次壓縮！',
    emoji: '🗜️',
    color: 'blue',
    route: '/webp-compress',
    externalUrl: null,
    status: 'beta',
    tags: ['個人', '工具', '圖片'],
  },
  routes: [
    { path: '/webp-compress', name: 'webp-compress', component: () => import('./pages/WebpCompressPage.vue') }, // WebP 圖片壓縮
  ],
}
