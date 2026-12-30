# 甜甜的小秘密 — 專案結構規範

> 本文件是所有開發者（與 AI Agent）必須遵守的結構規範。
> 每次新增 App、元件或資料時，請先確認符合本規範再動手。

---

## Mono-repo 根目錄

```
DDgame/                            ← 專案根目錄（GitHub: qwqw8910/DDgame）
├── vue-app/                       ← Vue 3 前端（唯一前端入口，部署 GitHub Pages）
├── server/                        ← Node.js + Socket.io 後端（部署 Render）
├── docs/                          ← 設計文件、規格、構想筆記（含本文件）
│   ├── STRUCTURE.md               ← 本規範文件（你在這裡）
│   ├── *-spec.md                  ← 各遊戲規格（witch-hunter / character-storm UI）
│   ├── design/                    ← 設計文件與 UI 規範
│   ├── ideas/                     ← 構想筆記（dinner-picker、pwa-support）
│   └── assets/                    ← 設計用原始素材（如 mountain-lodge-source/）
├── .github/workflows/             ← test.yml（PR 自動測試）、deploy.yml（Pages 部署）、keepalive.yml
├── package.json                   ← 根 workspace：`npm run dev` 同時啟動前後端
└── README.md                      ← 專案說明
```

> 其他開發用資料夾（`.vite/` 依賴快取、`node_modules/`、`vue-app/dist/`）是產生物，不要手動編輯。

### 根目錄規則
- **禁止** 在根目錄直接放 HTML / CSS / JS 業務邏輯檔案（歷史殘留已清除）
- 前端所有實作統一在 `vue-app/`
- 後端所有實作統一在 `server/`

---

## Vue 前端結構（`vue-app/src/`）

`src/` 之外，`vue-app/build/` 放建置用的程式：`invitePages.js`（Vite 外掛，替每個 App 產生連結預覽頁 `dist/i/<id>/`）、`shareImages.js`（用封面原圖產生預覽圖 `public/share/<id>.jpg`）。

### 現行結構（2026-09 完成遷移）

Portal 也是一個 app（`apps/portal/`），與其他工具一致，不再另外獨立於 `apps/` 之外——單一模式比「apps/ 用一種規則、portal/ 用另一種」更好維護。

```
vue-app/src/
│
├── apps/                          ← 各 App 自包含目錄（核心規則）
│   │
│   ├── registry.js                ← 彙整所有 apps/*/manifest.js → 路由表與首頁卡片清單
│   │
│   ├── portal/                    ← 平台入口（甜甜的小秘密首頁）
│   │   ├── manifest.js            ← 首頁路由（PortalPage 靜態 import，打包進主 bundle）
│   │   ├── pages/PortalPage.vue   ← 卡片清單來自 apps/registry.js 的 tools
│   │   └── components/ToolCard.vue
│   │
│   ├── know-me/                   ← App: 懂我再說（含 AdminPage.vue 題庫管理，路由 /admin，tool 卡片不含它）
│   │   ├── manifest.js            ← 這個 App 的路由與首頁卡片（每個 App 都有）
│   │   ├── pages/                 ← 該 App 的頁面元件
│   │   ├── components/            ← 該 App 專屬 UI 元件
│   │   ├── composables/           ← 該 App 專屬 composable（如 useKnowMe.js）
│   │   └── data/                  ← 該 App 專屬靜態資料
│   │
│   ├── dinner-picker/             ← App: 今晚吃什麼
│   ├── dinner-invite/             ← App: 晚餐邀請選擇器
│   ├── topic-generator/           ← App: 話題產生器
│   ├── character-storm/           ← App: 默契字囊團：字元風暴
│   ├── gender-score/              ← App: 十分男女
│   ├── story-canvas/              ← App: 故事關係圖
│   ├── ladder/                    ← App: 爬樓梯抽籤（純前端；結果編碼在網址裡，data/codec.js）
│   ├── mountain-lodge/            ← App: 山中別館殺人事件（後端：server/mountain-lodge/）
│   ├── gem-td/                    ← App: 甜點守衛戰（後端：server/gem-td/；規格 docs/gem-td-spec.md）。擺盤模式（單人、離線）：檔名有 plates 的檔案，規則以 @gt-plates 讀取；規格 docs/gem-td-plates-spec.md
│   ├── werewolf/                  ← App: 月夜村莊（狼人殺）（後端：server/werewolf/；規格 docs/werewolf-spec.md）
│   ├── dots-boxes/                ← App: 點格棋（後端：server/dots-boxes/；規格 docs/dots-boxes-spec.md）
│   ├── quoridor/                  ← App: 步步為營（後端：server/quoridor/；規格 docs/quoridor-spec.md）
│   ├── same-word/                 ← App: 同詞相遇（後端：server/same-word/；規格 docs/same-word-spec.md）
│   ├── nine-grid/                 ← App: 九宮格失控修復（後端：server/nine-grid/，照片存 Supabase Storage；規格 docs/nine-grid-spec.md）
│   ├── split-bill/                ← App: 分帳（後端：server/split-bill/，資料存 Supabase；規格 docs/ideas/split-bill-spec.md）
│   ├── script-murder/             ← App: 劇本殺（檔案地圖 docs/script-murder/code-map.md；後端：server/script-murder/，劇本只在後端；素材 public/script-murder/<劇本>/；規格 docs/script-murder-spec.md）
│   ├── gravity-run/               ← App: 重力跑者（單人無盡＋同機 2～4 人，全離線；模擬核心 server/gravity-run/sim 以 @gr-sim 讀取；規格 docs/gravity-run-spec.md）
│   ├── webp-compress/             ← App: 圖片壓縮（WebP/JPEG/PNG；純前端；@jsquash 編碼器跑在 shared/workers/ 的 Worker；manifest file_handlers 讓 PWA 可「開啟檔案」，由 main.js 的 registerFileHandler 接手）
│   │
│   └── [未來新 App slug]/          ← 遵循相同結構
│       ├── manifest.js
│       ├── pages/
│       ├── components/
│       ├── composables/
│       └── data/
│
├── shared/                        ← 跨 App 共用邏輯（被 2 個以上 App 使用才放這裡）
│   ├── api/config.js              ← 後端 URL 等共用設定（讀 VITE_* 環境變數）
│   ├── api/adminClient.js         ← 管理 API 請求（x-admin-password），題庫與照片管理共用
│   ├── workers/                   ← 圖片壓縮 Worker（裁切、縮圖、WebP/JPEG/PNG），圖片壓縮與九宮格共用
│   ├── data/shareLink.js          ← 要貼給別人的連結一律用這個產生（貼到 LINE、Discord 才有遊戲名稱與封面）
│   ├── data/identity.js           ← localStorage 的玩家 id、secret（證明身分用，不能顯示或放進網址）、暱稱；瀏覽器禁止儲存時改記在記憶體
│   ├── data/portalCovers.js       ← 各 App 的封面圖（首頁卡片、換遊戲選單共用）
│   ├── composables/
│   │   ├── useRoom.js             ← Socket.io 房間狀態 composable 基底（事件名稱讀 @protocol/room.json）
│   │   ├── createGameSocket.js    ← App 的 socket：建立連線、事件只註冊一次、重連後回到房間（分帳直接用這個）
│   │   ├── createGameClient.js    ← 遊戲 socket 用戶端工廠（建在 createGameSocket 上）：狀態、<prefix>:state/notice/error
│   │   ├── createSfxEngine.js     ← Web Audio 合成音效引擎：偏好、解鎖、tone/noise/chord、震動
│   │   ├── createSoundscape.js    ← 音效＋環境音兩個頻道（只要短音效就用 createSfxEngine）
│   │   ├── createForcedTheme.js   ← App 固定用自己的主題，離開時還原
│   │   ├── useRoomEntry.js        ← 房間頁共用流程：從網址進房、補暱稱、改名、toast、邀請朋友、離開
│   │   ├── useToast.js、useTheme.js ← toast（搭配 AppToast.vue）、深淺色切換
│   │   ├── useInvite.js           ← 打開邀請視窗（搭配 InviteDialog.vue：QR Code、系統分享、複製連結）
│   │   ├── useSwitchGame.js       ← 換個遊戲：房主選另一款，全房一起搬過去（搭配 room/SwitchGameButton.vue；useRoomEntry 已接上）
│   │   ├── useRename.js           ← 在房裡改名（按鈕在 RoomPlayerPanel 自己那一列；useRoomEntry 已接上）
│   │   ├── watchSlowStart.js      ← 後端休眠、連線等太久時換掉載入文字（createGameClient 已接上）
│   │   ├── useDismiss.js          ← 選單、設定面板：點外面或按 Esc 關閉
│   │   ├── useMediaQuery.js、useNow.js ← 畫面寬度條件、倒數時鐘
│   │   └── useGameGuide.js        ← 遊戲說明彈窗狀態
│   └── components/
│       ├── room/                  ← 房間頁共用外觀：RoomHeader、RoomLobby、RoomSoundButton（音效開關）、SwitchGameButton（換個遊戲，只有房主看得到）、RoomRenameForm（改名輸入框）…
│       ├── RoomPlayerPanel.vue    ← 房間玩家清單側欄（踢人、移交房主、改自己的名字）
│       ├── InviteDialog.vue       ← 邀請朋友視窗；房間頁都要放一個（固定淺色的 App 加 light）
│       ├── GameGuideModal.vue / GameGuideSection.vue ← 遊戲說明
│       └── PwaPrompt.vue          ← PWA 更新提示 / 安裝按鈕
│
├── router/
│   └── index.js                   ← 建立 router（路由表來自 apps/registry.js）、chunk 失效自動重載
├── assets/
│   ├── main.css                   ← Tailwind 4 入口：只依序 @import styles/ 底下的分檔（見下一節）
│   └── styles/                    ← 全站共用：tokens、base、keyframes、components-*、gravity-run、pwa
├── App.vue                        ← 根元件（只放 <RouterView />）
├── bootCover.js                   ← 第一個畫面：掛上後等字型（最多 0.6 秒）才露出，並拿掉載入畫面
└── main.js                        ← app 初始化；第一個頁面下載好才掛載，在那之前顯示 vue-app/index.html 的「載入中」
```

---

## 樣式規範（Tailwind CSS 4）

專案全面採用 Tailwind CSS 4（`@tailwindcss/vite` 插件），唯一樣式入口是 `vue-app/src/assets/main.css`，
它只負責依序 `@import` `assets/styles/` 底下的分檔（順序就是覆蓋順序，不要隨意調整）。下文提到「`main.css` 的 `@theme`」
指的是 `styles/tokens.css`，「`@layer components`」指的是 `styles/components-*.css`。

遊戲專屬的 CSS 放在 `apps/<id>/styles/`，由該 App 的頁面（或主題 composable）`import`，進入那個遊戲才會下載；
`main.css` 的內容每個人都會下載。獨立的 CSS 檔要用 `@apply` 時，開頭加 `@reference "../../../assets/main.css";`。

- **優先用 Tailwind utility class**，直接寫在 template 上。utility 寫得出來的樣式（間距、顏色、字級、排版、hover、RWD）不要另外寫 CSS。
- **`<style scoped>` 只用在 utility 不好表達的地方**：
  - 可以用：`@keyframes` 動畫、`<Transition>` 的 class、偽元素、多層漸層、複雜選擇器（依父層狀態改變子元素、`:deep()`）。
  - 顏色用 token（`var(--color-*)`），不要寫死色碼，否則淺色主題不會跟著換。
  - 同一段樣式有第二個元件要用時，搬到 `apps/<id>/styles/`（同一個 App）或 `assets/styles/components-*.css`（跨 App）。
  - scoped 裡的 `@keyframes` 會被 Vue 改名，template 上的 `animate-[名稱_...]` 對不到；動畫要寫成 scoped class。
  - 沒有 `scoped` 的 `<style>` 會影響全站，只在樣式必須跨元件生效時用，class 與動畫名稱要加 App 前綴（如 `sm-`）。
  - 既有檔案不用為了這條規則特地改寫，改到時再順手整理。
- **設計 token**：顏色、字體家族定義在 `main.css` 的 `@theme` 區塊（如 `--color-neon-rose`、`--color-heading`、`--font-sans`），Tailwind 會自動產生對應的 `bg-*`／`text-*`／`border-*` utility class。新增顏色 token 時，避免把顏色用途的字重複塞進 token 名稱裡（例如不要命名成 `--color-bg-card`，因為那會產生 `bg-bg-card` 這種多餘前綴的 class；改用 `--color-card`，對應 `bg-card`）。
- **明暗主題**：沿用既有的 `<html data-theme="light">` / 預設（暗色）機制，`[data-theme="light"]` 選擇器覆寫 `@theme` 的同名 `--color-*` 變數即可讓所有已產生的 utility class 自動跟著換色，不需要另外寫 `dark:` variant。
- **共用元件樣式**：跨檔案重複使用的視覺樣式（按鈕、卡片、徽章等，例如 `.btn-primary`、`.game-card`、`.badge-host`）用 Tailwind 的 `@layer components` + `@apply` 定義在 `main.css`，template 上仍然用語意化 class 名稱引用，不要把同一組 utility 字串複製貼上到每個用到的地方。
- **單一元件才用到的樣式**：直接把 Tailwind utility class 寫在該元件的 template 上（可用 arbitrary value，如 `text-[15px]`、`bg-[rgba(...)]`），不要為了單一元件另外建立全域 class；utility 寫不出來的部分依上面的規則用 `<style scoped>`。
- **Vue `<Transition>` / `<TransitionGroup>` 的 class**：Vue 是依 `name` prop 自動注入 `xxx-enter-active`／`xxx-leave-to` 等 class，這些 class 必須另外定義才會生效（不能只寫在 template 上）：只有一個元件用就寫在該元件的 `<style scoped>`（參考 `script-murder/components/room/SmActCurtain.vue`），多個元件共用就放 `styles/components-*.css` 或該 App 的 `styles/`（參考 `.toast-enter-active`）。
- **開源元件庫**：互動元件（對話框、下拉選單等）優先用 [Reka UI](https://reka-ui.com/)（headless，無預設樣式），樣式一樣用 Tailwind 表達，可參考 `apps/story-canvas/pages/StoryCanvasPage.vue` 和 `apps/know-me/pages/AdminPage.vue` 的 `DialogRoot`/`DialogContent` 用法。
- **RWD**：用 Tailwind 預設斷點（`sm` 640px 起），手機版（未加前綴的 class）優先設計，再用 `sm:`／`md:` 疊加桌機版樣式。

---

## App 命名規範

| 項目 | 規則 | 範例 |
|------|------|------|
| **目錄名稱** | kebab-case，和 `manifest.js` 的 `id` 一致 | `know-me`、`dinner-picker` |
| **路由 path** | 和目錄名稱一致 | `/game`（懂我再說例外，已建立）|
| **Page 元件** | PascalCase + `Page` 結尾 | `IndexPage.vue`、`RoomPage.vue` |
| **元件** | PascalCase + 功能描述 | `AnswerSection.vue`、`PlayerList.vue` |
| **Composable** | camelCase + `use` 前綴 | `useKnowMe.js`、`useGeolocation.js` |
| **資料檔** | camelCase | `questions.js`、`constants.js` |

---

## Import 依賴規則

```
┌─────────────────────────────────┐
│           apps/know-me/         │──→ shared/    ✅
│           apps/dinner-picker/   │──→ shared/    ✅
│           apps/portal/          │──→ shared/    ✅
│                                 │
│  apps/know-me → apps/dinner-    │              ❌ 禁止跨 App import
│  picker                         │
└─────────────────────────────────┘
```

### Always（一律遵守）
- App 專屬邏輯放在 `apps/[slug]/` 內，不外洩
- 跨 App 共用邏輯放在 `shared/`
- App 的頁面只由自己的 `apps/<slug>/manifest.js` import；`apps/registry.js` 彙整所有 manifest，router 與首頁都從它讀
- 每個 App 必須有 `manifest.js`；要出現在首頁就填 `tool`（管理用的 AdminPage 只放在 routes，不放 tool）

### Ask First（需先討論）
- 新增一個被多個 App 依賴的 `shared/` composable 或 component
- 修改 `shared/data/identity.js`（多個 App 共用）
- 調整路由結構

### Never（禁止）
- App 之間互相 import（`know-me` 引用 `dinner-picker` 的元件）
- 在 `App.vue` 放業務邏輯（只允許 `<RouterView />`）
- 在根目錄放前端 HTML / JS / CSS 業務邏輯檔案
- 將 API Key / 環境變數寫死在程式碼中（一律用 `VITE_*` 環境變數）

---

## 新增 App 標準流程

當需要新增第三個（或更多）App 時，按以下步驟執行：

### Step 1：在 `apps/` 建立目錄

```
apps/
└── my-new-app/           ← slug，kebab-case
    ├── pages/
    │   └── MyNewAppPage.vue
    ├── components/        ← 如有專屬元件
    ├── composables/       ← 如有專屬 composable
    └── data/              ← 如有專屬靜態資料
```

### Step 2：建立 `apps/my-new-app/manifest.js`

路由與首頁卡片寫在同一個檔案，`apps/registry.js` 會自動收進來，**不需要再改 `router/index.js` 或首頁**。

```js
export default {
  id: 'my-new-app',           // 必須和目錄名稱一致
  order: 200,                 // 首頁排序（小的在前）
  tool: {                     // 首頁卡片；null = 不上首頁
    name: '工具名稱',
    tagline: '一句話副標（15字以內）',
    description: '說明文字（30字以內）',
    emoji: '🎯',
    color: 'blue',            // （已停用）保留欄位
    route: '/my-new-app',
    externalUrl: null,
    status: 'coming-soon',    // coming-soon | beta | live
    tags: ['標籤'],           // 含「多人」的放首頁上方
  },
  // 多人連線遊戲才填：讓房主可以從別款「換個遊戲」帶全房過來。人數直接寫數字，和後端規則一致
  party: { room: 'my-new-app-room', min: 2, max: 6 },
  routes: [
    { path: '/my-new-app', name: 'my-new-app', component: () => import('./pages/MyNewAppPage.vue') },
  ],
}
```

封面：原圖（1536×1024 WebP）放 `docs/assets/portal-covers/<id>.webp`，縮成 768×512 放 `vue-app/src/assets/portal-covers/<id>.webp`，再到 `vue-app/` 執行 `npm run generate-share-images` 產生連結預覽圖。沒有封面會用預設圖。

### Step 3：多人遊戲接上共用框架

- 前端：`useMyNewApp()` 用 `shared/composables/createGameClient.js`，只列出遊戲動作（`emit('move', {...})` 會自動補前綴與 roomId）
- 資料不是「一局遊戲」的房間制 App（例：分帳）改用 `shared/composables/createGameSocket.js`，自己註冊事件
- 後端：`server/my-new-app/index.js` 用 `server/lib/gameNamespace.js` 的 `createGameNamespace()`，在 `server.js` 的 `GAMES` 註冊表加一行
- 房間頁：進房、暱稱、toast、邀請、離開用 `shared/composables/useRoomEntry.js`，並放一個 `<InviteDialog />`（參考 `script-murder/pages/ScriptMurderRoomPage.vue`）
- 換個遊戲：manifest 填 `party`，結算畫面放一顆 `<SwitchGameButton />`（大廳用 `RoomLobby` 就已經有）。不用 `useRoomEntry` 的房間頁要自己呼叫 `useSwitchGame(client)`。運作方式見 `server/room/README.md`
- 改名：用 `useRoomEntry` 與 `RoomPlayerPanel` 就有，預設隨時可以改。身分要保密的遊戲，後端 hooks 與 `useRoomEntry` 都要設 `canRename`（只在等待室回傳 true）；暱稱上限不是 12 字的，傳 `nicknameMax`
- 音效：用 `shared/composables/createSfxEngine.js`，只定義音色表；需要環境音用 `createSoundscape.js`

### Step 4：開發完成後將 status 改為 `'beta'`（測試中）或 `'live'`

---

## 後端結構（`server/`）

```
server/
├── server.js              ← 入口：環境變數、Express / Socket.io 初始化、遊戲註冊表（GAMES）、啟動
├── protocol/              ← 前後端共用協定（room.json：房間事件名稱與錯誤碼）；前端以 @protocol 讀取
├── lib/
│   ├── gameNamespace.js   ← 遊戲 namespace 共用框架（推送視圖、錯誤回報、房主檢查、計分、封存清理）
│   ├── gameError.js       ← GameError：遊戲規則錯誤（code + 訊息），各遊戲共用
│   ├── shuffle.js         ← 洗牌，可傳入 rng 讓測試固定亂數
│   ├── socketGuard.js     ← 每條連線的限流與 payload 結構檢查（由 room 模組自動安裝）
│   ├── gameSnapshots.js   ← 遊戲進度存檔（game_snapshots 表）：重啟、部署後接回同一局
│   ├── gameResume.js      ← 存檔與 gameNamespace 的接線：什麼時候存、怎麼放回記憶體
│   ├── processGuard.js    ← 漏接的錯誤只記錄不結束程序；關機前（SIGTERM）先存檔
│   └── adminAuth.js       ← 管理 API 密碼驗證（x-admin-password，含錯誤次數限制）
├── room/                  ← 共用房間模組（registerRoomHandlers、RoomCache、events、identity.js = 核對身分、restore.js = 重啟後等人重連、switchGame.js = 換個遊戲、rename.js = 房裡改名）；細節見 room/README.md
├── know-me/               ← 懂我再說（預設 namespace '/'，事件沒有前綴；index.js 事件、rounds.js 回合流程、logic.js 純規則、store.js 資料存取；admin.js = 題庫管理 API /api/km/admin）
├── character-storm/       ← namespace /character-storm（檔案分工見下方「字元風暴」一節）
├── mountain-lodge/        ← 山中別館殺人事件（index.js、gameLogic.js）
├── werewolf/              ← 月夜村莊 / 狼人殺（index.js；gameLogic.js 彙整 logic/ 的規則：發牌、夜晚、天亮、白天、視圖…）
├── gem-td/                ← 甜點守衛戰（index.js、gameLogic.js、waveSim.js、pathing.js、config.js）
│   └── plates/            ← 擺盤模式的確定性規則（純 ESM .mjs、零依賴，前端以 Vite alias @gt-plates 共用；目前只有前端使用）；balance.mjs = 平衡模擬
├── dots-boxes/            ← 點格棋（index.js、gameLogic.js；接共用框架的最小範例）
├── quoridor/              ← 步步為營（index.js、gameLogic.js）
├── same-word/             ← 同詞相遇（index.js；gameLogic.js 彙整 logic/ 的規則；prompts.js、relayThemes.js = 題庫）
├── nine-grid/             ← 九宮格失控修復（index.js；gameLogic.js 彙整 logic/ 的規則；gallery.js、photos.js、routes.js、admin.js = 玩家上傳的照片）
├── script-murder/         ← 劇本殺（index.js、view.js = 每人視圖、bots.js = 電腦玩家、engine/ = 流程引擎、scripts/<劇本>/ = 劇本內容）
├── split-bill/            ← 分帳（index.js、logic.js = 金額運算、store.js = 資料存取；資料以 DB 為準，不用 gameNamespace）
├── gravity-run/sim/       ← 重力跑者確定性模擬核心（純 ESM .mjs、零依賴，前端以 Vite alias @gr-sim 共用；目前只有前端使用，M2 起後端驗證）
├── tests/                 ← 所有後端測試（不放在模組資料夾內）；規則見 tests/README.md
│   ├── unit/<模組>/        ← 純函式單元測試，例如 unit/gem-td/gameLogic.test.js
│   ├── integration/       ← socket 整合測試，一個模組一個檔，例如 integration/gem-td.test.js
│   ├── helpers/           ← 測試共用工具（mockDb.js、tableDb.js = 記憶體假 DB；photoDb.js = 再加假 Storage；socketRoom.js = 開 server 與記錄事件的 client；restart.js = 重啟伺服器）
│   └── manual/            ← 需要真 server／Supabase 的手動腳本，npm test 不會跑
├── sql/                   ← 需要手動在 Supabase 執行的 SQL
├── package.json
└── README.md              ← 環境變數、部署、懂我再說事件總覽
```

- 每個遊戲模組匯出 `registerNamespace(io, db)`，在 `server.js` 的 `GAMES` 註冊表登記；遊戲規則純邏輯放 `gameLogic.js`
- 房間制遊戲優先用 `lib/gameNamespace.js`，index.js 只寫 hooks 與 actions（參考 `dots-boxes/index.js`）
- 遊戲狀態用一般物件與陣列（不要用 `Map`／`Set`），再填 `snapshot`，伺服器重啟後就能接回同一局；寫法見 `lib/gameNamespace.js` 開頭
- 測試：單元測試放 `tests/unit/<模組>/<檔名>.test.js`，socket 整合測試放 `tests/integration/<模組>.test.js`；放進去就會被 `npm test`（在 `server/` 下）跑到，不需改 `package.json`
- 「今晚吃什麼」「話題產生器」等純前端工具不經過此 server
- 新 App 需要後端時，在同一 server 加 namespace 模組，避免多 server 管理成本

---

## 環境變數規範

所有敏感設定透過環境變數注入，永遠不寫死在程式碼中。

```env
# vue-app/.env（本地開發用，不 commit）
VITE_SOCKET_URL=http://localhost:3000
```

- 前端**不直接連 Supabase**：所有讀寫都經過後端（service_role key 只存在 server 的環境變數）
  - 例外：圖片可以用後端簽的短效網址直接下載（例：九宮格的照片），不占 Render 的流量；前端仍然不能有任何金鑰

- `.env` 已在 `.gitignore` 中，commit 時只帶 `.env.example`
- 新增環境變數時，同步更新 `.env.example`

---

## 目前 App 清單

> 狀態與路由以各 App 的 `manifest.js` 為準；新增 App 或改狀態時一起更新這張表。

| slug | 名稱 | 狀態 | 路由 |
|------|------|------|------|
| `know-me` | 懂我再說 | 🟢 live | `/game`, `/room` |
| `dinner-picker` | 今晚吃什麼 | 🟢 live | `/dinner-picker` |
| `dinner-invite` | 晚餐邀請選擇器 | 🟢 live | `/dinner-invite` |
| `topic-generator` | 話題產生器 | 🟢 live | `/topic-generator` |
| `character-storm` | 默契字囊團：字元風暴 | 🟢 live | `/character-storm`, `/character-storm/room` |
| `gender-score` | 十分男女 | 🟢 live | `/gender-score` |
| `story-canvas` | 故事關係圖 | 🟢 live | `/story-canvas` |
| `ladder` | 爬樓梯抽籤 | 🟢 live | `/ladder`, `/ladder/result`, `/ladder/verify` |
| `mountain-lodge` | 山中別館殺人事件 | 🟢 live | `/mountain-lodge`, `/mountain-lodge/room` |
| `werewolf` | 月夜村莊（狼人殺） | 🟡 beta | `/werewolf`, `/werewolf/room` |
| `gem-td` | 甜點守衛戰 | 🟢 live | `/gem-td`, `/gem-td/room`, `/gem-td/plates` |
| `same-word` | 同詞相遇 | 🟢 live | `/same-word`, `/same-word/room` |
| `nine-grid` | 九宮格失控修復（暫名） | 🟡 beta | `/nine-grid`, `/nine-grid/room`, `/nine-grid/try`（單機試畫） |
| `dots-boxes` | 點格棋 | 🟢 live | `/dots-boxes`, `/dots-boxes/room` |
| `quoridor` | 步步為營 | 🟡 beta | `/quoridor`, `/quoridor/room` |
| `script-murder` | 劇本殺 | 🟡 beta | `/script-murder`, `/script-murder/room` |
| `split-bill` | 分帳 | 🟢 live | `/split-bill`, `/split-bill/room` |
| `webp-compress` | 圖片壓縮 | 🟡 beta | `/webp-compress` |
| `gravity-run` | 重力跑者 | 🟡 beta | `/gravity-run`, `/gravity-run/solo`, `/gravity-run/local` |

另有 `apps/know-me/pages/AdminPage.vue`（題庫管理後台，路由 `/admin`）：只在 know-me 的 manifest routes，不上首頁。登入用伺服器的 `KM_ADMIN_PASSWORD`（未設則沿用 `CS_ADMIN_PASSWORD`），讀寫經過後端 `/api/km/admin`。

---

## 字元風暴 — 房間系統規範

> 其他遊戲的規則與事件請見 `docs/witch-hunter-spec.md` 與 `docs/design/`。

### 後端架構（`server/character-storm/`）

```
server/character-storm/
├── index.js          ← Socket.io namespace /character-storm：cs:* 事件
├── hooks.js          ← 房間 hooks：進房／重連補發、離開、斷線、封存
├── turns.js          ← 換題：抽題、輪替猜題者、跳題、結束
├── rounds.js         ← 一題之內：收提示、收答案、揭曉
├── state.js          ← 一局的狀態與給各角色看的內容
├── roster.js         ← 玩家順序與在線名單
├── timer.js          ← 階段倒數
├── store.js          ← 題庫與玩家的資料存取
├── config.js         ← 可調的秒數（測試會改短）
├── filterLogic.js    ← 提示字元過濾與符號代換（validateHint / processHints）
├── roleAssign.js          ← 提示字數分配
└── admin.js、seed.js、sql/ ← 題庫管理 API、題庫種子與遷移
```

#### Socket 事件列表

| 方向 | 事件 | 說明 |
|------|------|------|
| C→S | `cs:create` | 建立房間（帶 roomId, nickname, playerId, maxPlayers）|
| C→S | `cs:join` | 加入房間（帶 roomId, nickname, playerId）|
| S→C | `cs:room-state` | 回傳完整房間狀態（加入/重連時）|
| S→C | `cs:error` | 錯誤通知（code: GAME_STARTED / ROOM_FULL / NICKNAME_TAKEN …）|
| C→S | `cs:start` | 房主開始遊戲 |
| S→C | `cs:round1-start` | 第一輪開始（角色分配）|
| S→C | `cs:role-assigned` | 個人角色通知（role / quota）|
| S→C | `cs:word-revealed` | 題目推送（僅提示者）|
| C→S | `cs:submit-hint` | 提示者送出提示（最多 4 字）|
| S→C | `cs:hint-progress` | 已送出提示的玩家 id 清單 |
| S→C | `cs:round1-result` | 第一輪結果（forGuesser / forProvider）|
| S→C | `cs:timer-tick` | 倒數秒數 |
| C→S | `cs:guess` | 猜題者送出猜測 |
| S→C | `cs:guess-result` | 猜題結果（correct / answer / a / b / wasRound2）|
| S→C | `cs:round2-start` | 第二輪開始 |
| S→C | `cs:round2-result` | 第二輪結果 |
| S→C | `cs:finished` | 本局結束 |

#### 重連機制
- 玩家斷線後重新進入同一房間（相同 playerId），後端自動識別為重連
- 重連時補發：角色、題目（若進行中）、上一階段結果（round1-result / round2-result）
- 遊戲已開始時，**新玩家（不同 playerId）無法加入**，收到 `GAME_STARTED` 錯誤
- 前端收到 `GAME_STARTED` 錯誤後，2.5 秒自動導回大廳

#### 暱稱規則
- 最多 **12 個字**，房間內暱稱不可重複

#### 提示規則
- 最多 **4 個中文字**（`maxlength="8"`，中文一字兩 byte）
- 不可包含題目本身的字
- 只能輸入中文字（不含數字、英文、標點）
- 不需填滿字數即可送出（≥ 1 字即可）
- 重複字元自動代換為固定符號（●▲■◆★✖✚⬢），衝突字元加底線標示

---

---

*最後更新：2026-12-27 — 玩家可以在房裡直接改名（`useRename.js`、`RoomRenameForm.vue`、`server/room/rename.js`）。*
