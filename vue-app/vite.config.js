import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { invitePages } from './build/invitePages.js'

// GitHub Pages repo: https://github.com/qwqw8910/DDgame
export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    invitePages(),
    VitePWA({
      // 'prompt': a new version waits instead of reloading a running game; PwaPrompt.vue applies it silently on load.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: '甜甜的小秘密',
        short_name: '甜甜小秘密',
        description: '多人互動推理小遊戲與派對工具',
        lang: 'zh-TW',
        start_url: '/DDgame/',
        scope: '/DDgame/',
        display: 'standalone',
        background_color: '#0a0a1a',
        theme_color: '#0a0a1a',
        // 讓 PWA 出現在圖片的「開啟檔案」清單，並可把圖片拖到桌面捷徑上（Chromium only）。
        // 檔案由 registerFileHandler（main.js）接手並導向 /webp-compress；action 必須在 scope 內。
        file_handlers: [
          {
            action: '/DDgame/',
            name: '圖片壓縮',
            accept: {
              'image/png': ['.png'],
              'image/jpeg': ['.jpg', '.jpeg'],
              'image/webp': ['.webp'],
              'image/avif': ['.avif'],
              'image/bmp': ['.bmp'],
            },
          },
        ],
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Large game assets (audio/bg/cards/...) are cached at runtime instead of precached.
        // wasm = WebP 壓縮器（@jsquash/webp），預先快取才能離線使用圖片壓縮。
        globPatterns: ['**/*.{js,css,html,svg,woff2,wasm}', '*.png'],
        // three.js 分包（月夜村莊 3D，gzip 約 150KB 以上）不預先快取：用到才由下方 runtimeCaching 存下來
        // i/ 是給聊天軟體抓預覽的頁面，裝了 PWA 的人由 index.html 直接接手，不需要快取
        globIgnores: ['mountain-lodge/**', '**/three-*.js', 'i/**'],
        navigateFallbackDenylist: [/^\/socket\.io\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // 月夜村莊 3D 分包（檔名 three-*.js，檔名含 hash 所以 CacheFirst 安全）：第一次進 3D 才下載並快取
            urlPattern: ({ sameOrigin, url }) => sameOrigin && /\/assets\/three-[^/]+\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'werewolf-three',
              expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // 首頁遊戲封面（src/assets/portal-covers → dist/assets/*.webp，檔名含 hash 所以 CacheFirst 安全）：
            // 不預先快取以免拖慢安裝，第一次看到首頁時存下來，之後離線也看得到
            urlPattern: ({ sameOrigin, url }) => sameOrigin && /\/assets\/[^/]+\.webp$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'portal-covers',
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // 甜點守衛戰的圖（public/gem-td/）：玩過一次後離線也能玩擺盤模式。檔名沒有 hash，所以先用舊的、背景更新
            urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.includes('/gem-td/') && url.pathname.endsWith('.webp'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'gem-td-assets',
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Same-origin lodge assets only; Socket.io / Supabase / API calls are never cached.
            urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.includes('/mountain-lodge/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'mountain-lodge-assets',
              expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  base: '/DDgame/',
  build: {
    rollupOptions: {
      output: {
        // three.js 與月夜村莊的 three/ 目錄（場景、角色、座位）打成同一個 three-* 分包；只由 WolfCampfire / WolfLookPicker 動態載入
        manualChunks(id) {
          if (id.includes('/node_modules/three/') || id.includes('/apps/werewolf/three/')) return 'three'
        },
      },
    },
  },
  // WebP 壓縮器是 WASM + 動態 import，Worker 必須用 ES 格式（預設 iife 不支援 code splitting）
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@jsquash/webp'] },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@/apps': fileURLToPath(new URL('./src/apps', import.meta.url)),
      '@/shared': fileURLToPath(new URL('./src/shared', import.meta.url)),
      // 前後端共用協定（事件名稱、錯誤碼）；放在 server/ 底下是因為 Render 只部署 server 資料夾
      '@protocol': fileURLToPath(new URL('../server/protocol', import.meta.url)),
      // 重力跑者的確定性模擬核心（純 ESM），前端預測與後端驗證共用同一份程式
      '@gr-sim': fileURLToPath(new URL('../server/gravity-run/sim', import.meta.url)),
      // 甜點守衛戰「擺盤模式」的規則（純 ESM），之後伺服器重算分數用同一份
      '@gt-plates': fileURLToPath(new URL('../server/gem-td/plates', import.meta.url)),
    },
  },
  // 允許 dev server 讀取 vue-app 以外的 ../server 底下的共用檔（protocol、gravity-run/sim、gem-td/plates）
  server: { fs: { allow: ['..'] } },
})
