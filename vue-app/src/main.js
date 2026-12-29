import { createApp } from 'vue'
import App    from './App.vue'
import router from './router/index.js'
import { partyGames } from './apps/registry.js'
import { PARTY_GAMES } from './shared/composables/useSwitchGame.js'
import { registerFileHandler } from './apps/webp-compress/composables/useIncomingImages.js'
import { mountThenReveal } from './bootCover.js'
import './assets/main.css'

const app = createApp(App).use(router).provide(PARTY_GAMES, partyGames)

// 第一個頁面的程式下載好才掛載；在那之前留著 index.html 的「載入中」，不會先出現一片空白
router.isReady().then(
  () => mountThenReveal(app, router),
  () => document.getElementById('boot')?.classList.add('is-stuck'),
)

// 以「開啟檔案」啟動 PWA（右鍵圖片 → 開啟檔案／拖到桌面捷徑）時，導向 WebP 壓縮頁
registerFileHandler(router)
