# 甜點守衛戰 — 精緻化改造計畫書（REFINE_PLAN）

> 審視範圍：`server/gem-td/**`、`vue-app/src/apps/gem-td/**`、`vue-app/src/assets/styles/gem-td.css`，以及它用到的共用模組（`server/lib/gameNamespace.js`、`vue-app/src/shared/**`）。
> 基準：`feat/mountain-lodge-refine` @ `3d60019`｜日期：2026-12-08
> 原則：沿用現有技術棧（Vue 3 + Tailwind 4 + Socket.io + Supabase + 既有 shared 元件），**不新增任何套件**；不改遊戲數值與規則（2.1 是補漏洞，不是改規則）。
> 狀態：階段 A～D 全部完成（2026-12-08，分支 feat/gem-td-refine，尚未 commit）。自動測試全綠、vue-app build 通過；§5 手動驗收待人工確認。備註：4.1 把 GemTdRoomPage 由 919 行拆到約 600 行（未達 < 450 的目標，剩下的多是模板）；4.4／4.6 沿用 origin/main 已有的共用 useToast／useConfirm（本計畫書寫成時尚未合併進分支）。
> 優先級：**P0** = 會讓玩家卡住或結果錯誤／**P1** = 明顯影響體驗、一致性或排行榜公平性／**P2** = 打磨與可維護性。
> 工作量：S（< 半天）、M（約 1 天）、L（2 天以上）。

---

## 0. 總覽

整體底子很好：純函式遊戲邏輯（`logic/`）測試覆蓋完整（單元 141 個、整合 12 個）、計時器錯誤有接住、`gt:state` 有壓縮、Canvas 有 dirty-flag 省電、a11y 標註也比大多數頁面完整。問題集中在：**入房／斷線／暫停這幾個邊界狀態**、**兩套視覺語言殘留**、**房間頁過度集中**。

| # | 優先級 | 維度 | 項目 |
|---|---|---|---|
| 3.1 | P0 | 韌性 | 進房後、收到第一包 state 或型錄前畫面全空白，沒有任何提示或重試 |
| 2.1 | P1 | 流程 | 暫停中仍可建造與購物（快捷鍵 + 伺服器都沒擋），排行榜通關時間又扣掉暫停時間 |
| 2.2 | P1 | 流程 | 斷線期間的操作被 socket.io 緩衝，重連後一次全送出 |
| 2.3 | P1 | 流程 | 購買類按鈕沒有送出中狀態，連點會重複扣款 |
| 2.4 | P1 | 流程 | 遊戲中看不出哪位隊友斷線 |
| 1.1 | P1 | 視覺 | 暱稱遮罩與錯誤畫面用的是全站霓虹樣式，跟甜點主題不搭 |
| 1.2 | P1 | 視覺 | 彈窗／卡片圓角與外殼四種寫法 |
| 1.3 | P1 | 視覺 | 大數字格式兩套（萬／億 vs. 英文 M） |
| 1.4 | P1 | 視覺 | 結算視窗：非房主沒有離開鈕、看不到最終地圖、缺 dialog 語意 |
| 3.2 | P1 | 韌性 | 邀請連結複製失敗也顯示「已複製」 |
| 3.3 | P1 | 韌性 | 排行榜切換頁籤有競態，舊回應會蓋掉新的 |
| 3.4 | P1 | 韌性 | 排行榜 API 每次撈 2000 筆、沒有快取 |
| 3.5 | P1 | 韌性 | 「提早結束」沒走 `closeFinished`，觀戰者收不到「可以加入下一局」 |
| 3.6 | P1 | 韌性 | 排行榜手機版長字串擠壓暱稱 |
| 4.1 | P1 | 架構 | `GemTdRoomPage.vue` 919 行，集中了版面、選取、快捷鍵、HUD、彈窗 |
| 4.2 | P1 | 架構 | 前後端重複常數，應改用 `server/protocol/gem-td.json` |
| 4.3 | P1 | 架構 | `gemName` 三處重複；`GEMS_PER_ROUND` 前端寫死 |
| 1.5 ~ 1.9 | P2 | 視覺 | 寫死色碼、字級過小、排行榜骨架屏、暫停彈窗、「更多」選單鍵盤 |
| 2.5 ~ 2.6 | P2 | 流程 | 透過連結進入就無法改開新房、入口按鈕沒有送出中狀態 |
| 3.7 ~ 3.10 | P2 | 韌性 | 繪圖迴圈沒防護、同步寫檔、排行榜 key 重複、自己解析 hash |
| 4.4 ~ 4.8 | P2 | 架構 | toast 重複、玩家狀態文案三份、matchMedia 散落、文案寫死數值、確認視窗邏輯 |

**建議施工順序（每一階段一個 commit）**：

1. **階段 A（韌性 P0／P1）**：3.1 → 2.1 → 2.2 → 2.3 → 3.2 → 3.5 → 3.3 → 3.4
2. **階段 B（架構，先拆再改畫面最省工）**：4.3 → 4.2 → 4.1 → 4.4 ~ 4.8
3. **階段 C（視覺統一）**：1.2 → 1.1 → 1.3 → 1.4 → 2.4 → 3.6
4. **階段 D（P2 打磨）**：其餘全部

---

## 1. 視覺一致性與微互動（UI/UX Polish）

### 1.1【P1】暱稱遮罩與錯誤畫面是全站霓虹樣式 ✅
- **涉及檔案**：`vue-app/src/apps/gem-td/pages/GemTdRoomPage.vue`（92–107 行）
- **現況問題**：「無法進入房間」「你已離開房間」「輸入暱稱」三個遮罩用的是全站共用的 `.overlay-card`（`--color-card` 底、`--color-border-glow` 霓虹邊框，定義在 `assets/styles/components-ui.css:377`）、`.neon-heading`、`.btn-primary`。其餘遊戲內彈窗（`GemConfirm`、暫停、結算）都是奶油白的甜點主題，這三個畫面一出現就像跳到別的產品。
- **具體修改方案**：
  - 三個遮罩改用 1.2 新增的 `.gt-dialog` 外殼，標題用 `font-sans text-xl font-bold text-(--gt-ink)`，按鈕改 `gt-btn gt-btn--lamp`。
  - 暱稱輸入的 `maxlength` 與入口頁一致（都是 8），`autocomplete="nickname"`，加 `enterkeyhint="go"`，掛上後自動 focus。
  - 「無法進入房間」多一顆次要按鈕「重試」（重新呼叫 `enter(nickname)`），因為最常見的原因是伺服器冷啟動逾時。

### 1.2【P1】彈窗與卡片的圓角、外殼有四種寫法 ✅
- **涉及檔案**：`components/GemConfirm.vue:3`（`rounded-[12px]`）、`pages/GemTdRoomPage.vue:67`（選單 `rounded-[10px]`）、`pages/GemTdRoomPage.vue:253`（暫停，**沒有圓角**）、`components/GemResult.vue:4`（結算，**沒有圓角**）、`components/GemLeaderboard.vue:19`（`rounded-lg`）、`assets/styles/gem-td.css`
- **現況問題**：同一層級的彈窗有的方角、有的 10px、有的 12px；陰影也只有選單有。
- **具體修改方案**：
  - `gem-td.css` 的 `:root`（第 7 行起的 token 區）新增 `--gt-radius-sm: 8px; --gt-radius-md: 12px; --gt-radius-lg: 16px;`。
  - 新增元件類別 `.gt-dialog { border: 1px solid var(--gt-line); background: var(--gt-surface); color: var(--gt-text); border-radius: var(--gt-radius-lg); box-shadow: var(--gt-shadow); }`。
  - `GemConfirm`、暫停、結算、1.1 的三個遮罩一律套 `.gt-dialog`；選單用 `--gt-radius-md`；排行榜列、`gt-row`、`gt-card` 統一 `--gt-radius-md`。
  - 搜尋 `rounded-\[` 把 gem-td 底下剩餘的魔術數字換成 token。

### 1.3【P1】大數字格式有兩套 ✅
- **涉及檔案**：`components/GemPanel.vue`（`compact()`：12.3萬／1.2億）、`components/GemResult.vue`（`fmtBig()`：`Intl` 英文 compact → 98.8M）、`components/GemTestBoard.vue` 等直接 `toLocaleString()`
- **現況問題**：同一座塔的總傷，在右欄寫「1.2億」、在結算寫「120M」，玩家會以為是不同數字。
- **具體修改方案**：新增 `apps/gem-td/data/format.js`，匯出 `formatBig(n)`（< 1 萬原數字加千分位；≥ 1 萬用「萬」；≥ 1 億用「億」，小數一位、去尾 0）與 `formatTime(seconds)`（`m:ss`，排行榜已有一份）。`GemPanel`、`GemResult`、`GemTestBoard`、`GemLeaderboard`、`GemRelayInfo` 全部改用；完整數字一律放進 `title`。

### 1.4【P1】結算視窗：非房主沒有出口、看不到最終地圖、缺 dialog 語意 ✅
- **涉及檔案**：`components/GemResult.vue`、`pages/GemTdRoomPage.vue`（260–262 行）
- **現況問題**：
  - 結算是全螢幕 `.overlay`，蓋住了標題列的「更多 → 離開房間」。非房主只看到「等房主開新的一局」，**沒有任何按鈕可以離開**。
  - 打完想回頭看自己的迷宮長什麼樣子做不到。
  - 外層沒有 `role="dialog"`、`aria-modal`、`aria-labelledby`。
- **具體修改方案**：
  - 底部按鈕區：房主「回大廳再來一局」（主要）；所有人都有次要的「離開房間」（emit `leave`，頁面接到後走既有的 `goHome()` 確認流程）。
  - 標題右側加一顆「看地圖」切換：收合成畫面底部一條 `gt-dialog` 小橫幅（標題 + 「展開結算」），地圖可平移縮放；再按展開。狀態放在 `GemResult` 內部 `ref`，換局時重設。
  - 外層加 `role="dialog" aria-modal="true" aria-labelledby="gt-result-title"`，打開時 focus 主按鈕。
  - 勝利時對標題做一次 0.4s 的 scale-in（`prefers-reduced-motion` 時關閉）。

### 1.5【P2】寫死色碼散在元件裡 ✅
- **涉及檔案**：`components/GemMiniMap.vue`（37–90 行，8 個 hex）、`components/GemPanel.vue`（`RATE_COLORS`）、`components/GemRelayInfo.vue:7` 與 `components/GemWaveBar.vue:9`（`bg-[#3CCB72]` 等血條色）、`components/GemRecipes.vue:117` 與 `components/GemTowerDex.vue:149`（`#E5B400` 星星）
- **現況問題**：主題 token 只在 CSS 定義，元件各自寫死，改色要改好幾處；血條的綠／黃／紅兩個元件各寫一次。
- **具體修改方案**：
  - `gem-td.css` 新增 `--gt-good`（#3CCB72）、`--gt-warn`（#F2B233）、`--gt-star`（#E5B400），血條與星星改用 `bg-(--gt-good)` 等。
  - Canvas 讀不到 CSS 變數：`GemMiniMap` 的顏色改從 `board/boardShared.js` 的 `BOARD_COLOR` 取（缺的鍵就補進去），跟主地圖同一份。
  - `RATE_COLORS` 移到 `data/gems.js`，旁邊註明對應品質 Lv1–6。

### 1.6【P2】次要說明字級過小 ✅
- **涉及檔案**：`components/GemPanel.vue`（54、179、185、256 行附近的 `text-xs`）、`components/GemLeaderboard.vue`
- **現況問題**：補血價格說明、熟練度效果、重骰說明是 12px 的中文，在手機上很難讀；同一種「附註」有的 `text-xs`、有的 `text-xs max-xl:text-sm`、有的 `text-sm`。
- **具體修改方案**：在 `gem-td.css` 定義 `.gt-note { font-size: 13px; line-height: 1.45; color: var(--gt-muted); }`，所有附註改用它；`text-xs` 只留給 `<kbd>`、數字角標這類非句子內容。

### 1.7【P2】排行榜的載入狀態只有一行字 ✅
- **涉及檔案**：`components/GemLeaderboard.vue:14`
- **現況問題**：「載入中…」一行字，載入完成時版面突然撐開（`min-h-[200px]` 只擋住一部分），伺服器冷啟動時要等好幾秒。
- **具體修改方案**：載入中改成 5 列骨架（跟正式列同一個 grid：圓形名次 + 兩條灰條 + 右側一條），用 `animate-pulse`，`motion-reduce:animate-none`。錯誤狀態加「重試」按鈕。

### 1.8【P2】暫停彈窗太陽春 ✅
- **涉及檔案**：`pages/GemTdRoomPage.vue:252-257`
- **現況問題**：只有「繼續遊戲」，沒有 dialog 語意、沒有預設焦點；暫停時常見的需求（看說明、離開）要先繼續才能做。
- **具體修改方案**：套 `.gt-dialog`、`role="dialog" aria-modal="true"`、開啟時 focus「繼續遊戲」；下面加兩顆次要按鈕「怎麼玩」（`guide.open`）與「離開房間」（`goHome`）。

### 1.9【P2】「更多」選單沒有鍵盤操作 ✅
- **涉及檔案**：`pages/GemTdRoomPage.vue:62-76`
- **現況問題**：按 Esc 不會關（`handleKey` 的 Escape 分支沒處理 `menuOpen`，而且選單不在遊戲中時快捷鍵也是關著的）；關閉後焦點沒有回到觸發按鈕；`role="menu"` 卻沒有方向鍵移動。
- **具體修改方案**：選單容器加 `@keydown.esc.stop="closeMenu"`、`@keydown.down/up.prevent` 在 `menuitem` 之間移動焦點；打開時 focus 第一項；`closeMenu()` 把焦點還給按鈕。`handleKey` 的 Escape 分支最前面加 `if (menuOpen.value) { menuOpen.value = false; return true }`。

---

## 2. 操作流程與人體工學（User Flow）

### 2.1【P1】暫停中仍可建造與購物，排行榜通關時間被灌水 ✅
- **涉及檔案**：`server/gem-td/logic/util.js`（`requireBuild`）、`server/gem-td/logic/placement.js`、`server/gem-td/logic/shop.js`、`server/gem-td/logic/builders.js`、`pages/GemTdRoomPage.vue:831-833`
- **現況問題**：伺服器只有 `setReady` 與 `castSkill` 檢查 `game.paused`；放置、保留、合成、升品質、許願、研究、拆除、換位都照樣成立。暫停遮罩擋住了滑鼠，但**快捷鍵仍然有效**（`useGemTdKeys` 的 `enabled()` 沒看 `paused`）。暫停時建造倒數凍結，而 `results.js` 的通關秒數又扣掉 `pausedMs`，等於單人局可以「暫停 → 用鍵盤慢慢蓋完 → 繼續」，排行榜的通關時間不公平。
- **具體修改方案**：
  - `logic/util.js` 新增 `requireActiveBuild(game)` = `requireBuild(game)` + `if (game.paused) throw new GameError('PAUSED', '遊戲暫停中')`；`placement.js`、`shop.js`、`builders.js` 裡所有建造階段動作與 `undo`、`buyLife` 改呼叫它（`autoResolve` 走內部函式不受影響，因為暫停時計時器本來就停了）。
  - 前端 `useGemTdKeys` 的 `enabled()` 加上 `!view.value?.paused`，但 `KeyP` 例外（暫停時要能按 P 繼續）：把判斷改成 `handleKey` 開頭 `if (v.paused && code !== 'KeyP') return false`。
  - 單元測試：`gameLogic.test.js` 補「暫停中 place／upgradeQuality／undo 丟 PAUSED」「取消暫停後恢復正常」。
- **工作量**：S

### 2.2【P1】斷線期間的操作被緩衝，重連後一次送出 ✅
- **涉及檔案**：`composables/useGemTd.js`、`pages/GemTdRoomPage.vue`、`shared/components/ConnectionBanner.vue`（只讀）
- **現況問題**：socket.io 用戶端預設會把斷線期間的 `emit` 放進 `sendBuffer`，重連後依序送出。玩家在斷線時連點地圖或商店，重連那一刻這些操作會以「舊的判斷」一次執行（放到已經不想放的格子、重複購買）。現在畫面上只有一條 `ConnectionBanner`，地圖與右欄都還能點。
- **具體修改方案**：
  - `useGemTd.js` 把所有遊戲動作包一層 `act(name, payload)`：`if (!roomState.connected) { return false }`，不呼叫 `emit`；頁面在回傳 false 時顯示 toast「連線中斷，這個操作沒有送出」。
  - 遊戲畫面 `<main class="gt-game">` 在 `!roomState.connected` 時加 `inert` 與半透明遮罩「重新連線中…」（遮罩內放 spinner，沿用 `.spinner`）；重連並收到新的 `gt:state` 後自動移除。
- **工作量**：S

### 2.3【P1】購買類按鈕沒有送出中狀態，連點重複扣款 ✅
- **涉及檔案**：`components/GemPanel.vue`（升品質、補血、研究、許願、重骰、圖示列）、`composables/useGemTd.js`
- **現況問題**：按下後要等伺服器回 `gt:state` 才更新金幣；這段期間按鈕仍可按。補血、研究、升品質連點兩下就會買兩次（雖然能還原，但要玩家自己發現）。
- **具體修改方案**：
  - `useGemTd.js` 加一個 `pending = reactive(new Set())`：`upgradeQuality`、`buyLife`、`reroll`、`makeWish`、`upgradeResearch`、`combine`、`keep`、`merge`、`ready` 送出時把動作名稱加入，收到下一包 `gt:state`（`applyView`）或 `gt:error` 時清空，另設 1.5 秒保險逾時。
  - `GemPanel` 對應按鈕 `:disabled="... || pending.has('buy-life')"`，送出中按鈕上的文字後面加一個小 spinner（`.gt-btn--busy`，CSS 偽元素，reduced-motion 時改成靜態「…」）。
  - 快捷鍵（U／D／K／M／R）也檢查同一個 `pending`。
- **工作量**：M

### 2.4【P1】遊戲中看不出哪位隊友斷線 ✅
- **涉及檔案**：`components/GemPlayerTabs.vue`、`components/GemRelayInfo.vue`、`pages/GemTdRoomPage.vue`（`teamRows`，427–437 行）
- **現況問題**：只有等待大廳（`GemLobby.vue:12`）用 `is_online` 顯示灰點；進入遊戲後，玩家列表只顯示「放置 3／5」「已準備」。隊友斷線時，其他人只看到倒數一直跑，不知道在等誰。
- **具體修改方案**：頁面把 `roomState.players` 轉成 `onlineIds`（Set）傳給三處列表；離線的人名稱旁加灰色「離線」標籤（`text-(--gt-faint)`），狀態欄改寫「離線，時間到自動代選」。合作迷宮的 `teamRows` 同步處理。
- **工作量**：S

### 2.5【P2】透過邀請連結進入就不能改開新房 ✅
- **涉及檔案**：`pages/GemTdLobbyPage.vue:114-130`
- **現況問題**：網址帶 `?room=` 時整個「開新房間」區塊被隱藏，房號錯了或房間已結束的人只能自己改網址。
- **具體修改方案**：加入區塊下方加一行文字按鈕「改為開新房間」：清掉 `hasRoomFromUrl` 與 `joinCode`，並 `router.replace({ name: 'gem-td' })`。

### 2.6【P2】入口頁按鈕沒有送出中狀態 ✅
- **涉及檔案**：`pages/GemTdLobbyPage.vue`
- **現況問題**：「開房間／加入房間」按下後到房間頁載入之間沒有回饋，連點會 push 兩次路由。
- **具體修改方案**：加 `navigating` 旗標，按下後兩顆按鈕 `disabled`、文字換成「進入中…」；路由失敗（`router.push` reject）時還原。

---

## 3. 邊界條件與系統韌性（Edge Cases & Error Handling）

### 3.1【P0】進房後、收到 state 或型錄前畫面全空白 ✅
- **涉及檔案**：`pages/GemTdRoomPage.vue`（87–122 行的 `v-if` 鏈）、`composables/useGemTd.js`
- **現況問題**：模板依序判斷 `loading → kicked/error → showNickname → waiting → coop 手機 → (view.board && catalog)`，**最後沒有 `v-else`**。只要 `loading` 已經結束但 `view` 還是 null，或 `gt:catalog` 沒收到（觀戰者靠 `sync` 主動索取，那一包掉了就不會再來），整頁只剩標題列，沒有提示也沒有重試。
- **具體修改方案**：
  - 鏈尾加 `<main v-else class="...">` 骨架畫面：左欄兩張灰卡、中間方形地圖灰塊、底部一條灰列（`animate-pulse`），中央文字「同步遊戲畫面中…」。
  - `useGemTd.js` 匯出 `requestSync: () => emit('sync')`（伺服器已有 `sync` 動作，觀戰者也允許）。頁面在骨架出現 3 秒後自動呼叫一次；8 秒後顯示「重新同步」按鈕與「回到入口」。
- **測試**：整合測試補一個「觀戰者 emit sync 收到 gt:catalog 與 gt:state」（若已有就略過）。
- **工作量**：S

### 3.2【P1】邀請連結複製失敗也顯示「已複製」 ✅
- **涉及檔案**：`pages/GemTdRoomPage.vue:885-891`（`handleCopyLink`）、`components/GemLobby.vue:6`
- **現況問題**：`shared/composables/useRoom.js:310` 的 `copyInviteLink` 回傳 `Promise<boolean>`（註解寫明 false 時呼叫端要提示手動複製），gem-td 沒有 await，一律顯示成功。區網 http、iOS 權限拒絕時，玩家以為複製了，貼出去是空的。
- **具體修改方案**：`handleCopyLink` 改 `async`，`const ok = await copyInviteLink()`；成功維持原行為；失敗時 toast「瀏覽器不允許自動複製，請長按房號複製」，並把房號那段文字設成 `select-all`（`GemLobby` 房號 `<p>` 加 `select-all`），讓長按一次就能選取。

### 3.3【P1】排行榜切換頁籤有競態 ✅
- **涉及檔案**：`components/GemLeaderboard.vue:68-87`
- **現況問題**：快速點「一般 → 環形接力」，若「一般」的回應比較晚回來，會覆蓋掉環形接力的資料，標題卻是環形接力。
- **具體修改方案**：`load()` 開頭 `const token = ++reqId`，`await` 之後 `if (token !== reqId) return`；並用 `AbortController` 取消上一個請求。兩個榜的結果用 `Map` 快取在元件內，切回來先顯示快取再背景更新。

### 3.4【P1】排行榜 API 每次都撈 2000 筆、沒有快取 ✅
- **涉及檔案**：`server/gem-td/leaderboard.js`
- **現況問題**：每次打開入口頁都會對 Supabase 各撈最多 2000 筆再在 Node 排序；入口頁是流量最大的頁面。
- **具體修改方案**：
  - 模組內 `const cache = { single: null, relay: null }`，每筆存 `{ rows, at }`，60 秒內直接回傳；`saveRecords` 成功寫入後把對應的快取清掉，新成績立刻看得到。
  - 回應加 `Cache-Control: public, max-age=30`。
  - 附帶修正：目前用 `reached_wave` 排序取前 2000 筆，再依「含難度倍率」的分數排，資料超過 2000 筆後，困難模式較低波數、但分數更高的紀錄可能被截掉。在註解記錄這個限制，等資料量接近時再改成 DB 端計算分數（本次不改 schema）。
- **測試**：單元測試 mock db，驗證 60 秒內第二次不打 DB、`saveRecords` 後失效。

### 3.5【P1】「提早結束」沒走 `closeFinished` ✅
- **涉及檔案**：`server/gem-td/index.js:360-366`
- **現況問題**：`finish-now` 自己 `clearTimers → finishNow → savePlaytest → setRoomStatus → pushState`，少了 `kit.offerSeatToSpectators(roomId)`。正常結束時觀戰者會收到「可以加入下一局」，提早結束時不會，結算畫面的「加入下一局」按鈕不出現。
- **具體修改方案**：改成 `L.finishNow(game); closeFinished(roomId, game);`（`finishNow` 設了 `aborted`，`buildRecords` 回傳空陣列，`saveRecords` 不會寫入，行為不變）。
- **測試**：整合測試補「房主提早結束 → 觀戰者收到 spectator-can-join」。

### 3.6【P1】排行榜手機版長字串擠壓暱稱 ✅
- **涉及檔案**：`components/GemLeaderboard.vue:18-31`
- **現況問題**：右欄 `sub(r)` 可能是「通關 · 12:34 · 傷害 87% · 迷宮 123 格（×2.3）」，不換行也不截斷；在 360px 寬的手機上把中間的暱稱擠到只剩一兩個字。
- **具體修改方案**：右欄只放分數；`sub` 移到中間欄第三行（`text-(--gt-muted) gt-note`），可換行。`sm:` 以上維持現在的三欄。

### 3.7【P2】Canvas 繪圖迴圈沒有防護 ✅
- **涉及檔案**：`components/GemBoard.vue:295-350`（`draw`）、`components/GemRingBoard.vue`（同結構）
- **現況問題**：任何一個 draw 函式丟例外（例如 frame 裡出現型錄沒有的怪物 type），之後每一幀都會丟，console 被洗版，地圖停在半張。
- **具體修改方案**：`draw` 在 `requestAnimationFrame` 之後的主體包 `try/catch`；catch 時 `tween.reset()`、`dirty = true`，並用時間戳節流，5 秒最多 `console.error` 一次。

### 3.8【P2】試玩紀錄同步寫檔 ✅
- **涉及檔案**：`server/gem-td/playtestLog.js`
- **現況問題**：`fs.appendFileSync` 在事件迴圈上執行；檔案變大或磁碟慢時會卡住所有房間的 tick。
- **具體修改方案**：改 `fs.promises.mkdir` + `fs.promises.appendFile`，函式改成 async、回傳 `Promise<boolean>`；呼叫端（`index.js` 的 `savePlaytest`）不 await，只 `.catch` 記 log。同步更新 `playtestLog.test.js`。

### 3.9【P2】排行榜列的 key 可能重複 ✅
- **涉及檔案**：`components/GemLeaderboard.vue:18`
- **現況問題**：key 是 `${r.name}-${r.at}`；環形接力同一局每位真人一筆、`created_at` 相同，兩位玩家同名時 key 重複。
- **具體修改方案**：key 改 `${i}-${r.at}`（排名本身就是穩定的）。

### 3.10【P2】入口頁自己解析 hash ✅
- **涉及檔案**：`pages/GemTdLobbyPage.vue:176-182`
- **現況問題**：用 `window.location.hash.split('?')` 取房號，路由模式一改就壞。
- **具體修改方案**：改用 `useRoute().query.room`。

---

## 4. 架構整潔度（Code Quality）

### 4.1【P1】`GemTdRoomPage.vue` 919 行，職責過多 ✅
- **涉及檔案**：`pages/GemTdRoomPage.vue`、新增 `composables/` 下 4 個檔案
- **現況問題**：一個檔案同時處理：三個 `matchMedia` 版面判斷、右欄捲動偵測、選取／合成選位／換位狀態、HUD 衍生值（血量、受傷閃爍、金幣、倒數、步驟提示）、130 行的快捷鍵 `switch`、確認視窗、toast、進出房間。任何修改都要讀完全檔；快捷鍵條件要跟 `GemPanel` 手動保持一致。
- **具體修改方案**（純搬移，不改行為）：
  - `composables/useGemViewport.js`：`isWide`／`isLg`／`isPhone`、寫回 `useGemLayout` 的 `desktop`／`lgLayout`、`prefersReducedMotion`，以及 listener 的註冊與移除。（`GemBoard`、`GemRingBoard` 的 `reducedMotion` 也改從這裡取，見 4.7）
  - `composables/useGemSelection.js`：`selectedSlot`、`selectedId`、`swapFrom`、`combinePick` 與 `onCell`／`onTower`／`onCombine`／`chooseCombineAt`／`clearSelection` 與相關 watch。
  - `composables/useGemHud.js`：`lives`、`livesLow`、`hurt`、`gold`、`secondsLeft`、`ring`、`readyStat`、`phaseHint`、`waveBrief`、`waveNumber`（含 250ms 時鐘與清理）。
  - `composables/useGemHotkeys.js`：`handleKey` 與 `DIGITS`，接收一個 context 物件（view、me、selection、actions、layout 旗標）。
  - 頁面只剩模板、組裝 composable、進出房間與彈窗。目標 < 450 行。
- **驗收**：拆完後手動跑一輪單人局（放置、保留、合成選位、換位、暫停、快捷鍵 1–5／K／M／R／Z／U／D／S／Del／B／Esc），行為與拆分前相同。
- **工作量**：M

### 4.2【P1】前後端重複常數 ✅
- **涉及檔案**：`vue-app/src/apps/gem-td/data/gems.js`（`MIN_PLAYERS`、`MAX_PLAYERS`、`WAVE_CHOICES`、`BUILD_CHOICES`、`DIFFICULTY_CHOICES` 的值、`COOP_LIMITS`、`SPEEDS`）、`server/gem-td/config.js`（11–26 行）、新增 `server/protocol/gem-td.json`
- **現況問題**：波數、建造秒數、難度、倍速、人數上下限前後端各寫一份；伺服器改了選項，前端選單不會跟著變，送出不在清單內的值會被 `resolveOptions` 默默改回預設。專案已有 `server/protocol/same-word.json` 的做法（前端用 `@protocol/same-word.json` 匯入）。
- **具體修改方案**：
  - 新增 `server/protocol/gem-td.json`：`minPlayers`、`maxPlayers`、`gemsPerRound`、`waveChoices`、`buildSecondChoices`、`difficultyIds`、`speedChoices`、`coop: { minPlayers, maxPlayers }`、`nicknameMax: 8`。
  - `config.js` 改從 JSON 讀這些值；`gems.js` 只保留「值 → 中文標籤」的對照，選項清單由 JSON 的值 map 出來（標籤缺漏時退回顯示數字）。
  - 更新 `server/protocol/README.md` 的清單。
- **工作量**：S

### 4.3【P1】`gemName` 三處重複、`GEMS_PER_ROUND` 前端寫死 ✅
- **涉及檔案**：`components/GemPanel.vue:347`、`components/GemResult.vue:110`（`topTowerName`）、`components/GemTowerDex.vue:34`、`components/GemPanel.vue:422`
- **現況問題**：「Lv3 精緻馬卡龍」的組字規則寫了三次；`GemPanel` 寫死 `GEMS_PER_ROUND = 5`，其他元件都用 `catalog.gemsPerRound`。
- **具體修改方案**：`data/gems.js` 新增 `gemName(catalog, kind, level)`（含 `isSpecial` 分支），三處改用；`GemPanel` 改用 `catalog.gemsPerRound`（或 4.2 的 protocol 值）。

### 4.4【P2】Toast 邏輯兩頁各一份 ✅
- **涉及檔案**：`pages/GemTdLobbyPage.vue:163-169`、`pages/GemTdRoomPage.vue:660-666`、`shared/composables/useToast.js`、`shared/components/AppToast.vue`
- **具體修改方案**：兩頁改用 `useToast()` + `<AppToast>`（mountain-lodge 已經這樣用）；保留各自的預設秒數。

### 4.5【P2】三份「玩家建造狀態」文案 ✅
- **涉及檔案**：`pages/GemTdRoomPage.vue:433`、`components/GemPlayerTabs.vue:35`、`components/GemRelayInfo.vue:104`
- **具體修改方案**：`data/gems.js` 新增 `buildStatusText(player, catalog, { online })`，回傳 `{ text, alert }`；2.4 的「離線」也在這裡處理，三處共用。

### 4.6【P2】確認視窗邏輯寫在頁面裡 ✅
- **涉及檔案**：`pages/GemTdRoomPage.vue:858-873`、`components/GemConfirm.vue`、`shared/composables/useConfirm.js`
- **具體修改方案**：先讀 `useConfirm.js` 的 API；若能回傳 Promise 並接受自訂元件，頁面改用 `await confirm({...})`，`GemConfirm` 只負責甜點主題的外觀。不能的話就把 `ask/confirmYes/confirmNo` 搬到 `composables/useGemConfirm.js`，不要動 shared。

### 4.7【P2】`matchMedia` 散落四處 ✅
- **涉及檔案**：`components/GemBoard.vue:244`、`components/GemRingBoard.vue:86`、`composables/useGemTdKeys.js:13`、`pages/GemTdRoomPage.vue:319,323,448`
- **具體修改方案**：併入 4.1 的 `useGemViewport.js`（模組層級單例，第一次使用時建立 listener）。

### 4.8【P2】文案寫死數值，和實際規則不一致 ✅
- **涉及檔案**：`composables/useGemTdKeys.js:56`、`components/GemPanel.vue:256`（補血說明）、`server/gem-td/config.js:83-86`、`catalog()`
- **現況問題**：
  - 快捷鍵說明寫「切換 1／2 倍速」，實際是 1／2／4 倍（`SPEEDS = [1, 2, 4]`）。
  - 補血說明寫死「最多 30 金」，數值在 `config.js` 的 `LIFE_MAX`。
- **具體修改方案**：快捷鍵說明改「切換 1／2／4 倍速」；`catalog()` 加 `lifeMax: LIFE_MAX`，說明改用 `catalog.lifeMax`。

---

## 5. 驗收清單（完成後逐項確認）

**自動測試**
- [ ] `cd server && npm test` 全綠（含新增：暫停中動作被拒、排行榜快取、提早結束通知觀戰者、試玩紀錄非同步）
- [ ] `cd vue-app && npm run build` 無錯誤、無新警告

**手動（用 `npm run dev` 起前後端，電腦 1280px、手機 375px 各跑一次）**
- [ ] 進房瞬間看到骨架畫面，不會是空白頁；斷開 `gt:catalog`（DevTools 阻擋或模擬）時 3 秒後自動重新同步
- [ ] 單人局暫停後：快捷鍵 1–5／U／R 無效、P 可以繼續；伺服器拒絕暫停中的放置
- [ ] DevTools 切到 Offline：地圖與右欄不可操作並顯示「重新連線中…」；恢復後狀態正確、沒有補送舊操作
- [ ] 連點「補血」「提升品質」只扣一次
- [ ] 多人局一位玩家關掉分頁：其他人的玩家列表顯示「離線」
- [ ] 結算畫面：非房主有「離開房間」；「看地圖」可收合／展開
- [ ] 「提早結束」後觀戰者看到「加入下一局」
- [ ] http 區網開啟時複製連結會提示手動複製
- [ ] 排行榜快速切換頁籤，最後顯示的資料與選中的頁籤一致；手機版暱稱不被擠掉
- [ ] 所有彈窗（確認、暫停、結算、暱稱、錯誤）外觀一致（同圓角、同邊框、同陰影）
- [ ] 總傷數字在右欄與結算顯示一致（萬／億）
- [ ] `prefers-reduced-motion` 開啟時沒有 pulse／scale 動畫

---

## 6. 執行注意事項

- 不新增 npm 套件；不改 `config.js` 的平衡數值；不改共用模組（`server/room`、`server/lib/gameNamespace.js`、`shared/**`）的行為，只讀或匯入。
- 每完成一個階段（A／B／C／D）就跑一次 §5 的自動測試；是否 commit 由使用者決定，執行者不自行 commit。
- 依專案慣例，網頁版改動會影響玩法、規則或介面流程時（2.1、2.2、2.3、1.4 屬於這類），完成後在 Steam 版文件 `C:\Users\KuohaoLu\Desktop\Project\個人測試\迷宮築夢者\docs\10-web-sync.md` 最上方新增一筆同步紀錄（網頁版做了什麼、與 Steam 文件的衝突、可優化方向），並更新該檔的同步狀態總表；範本在該檔最後。只動 docs，不動 Steam 版程式。
- 完成的項目在本文件標題後加 ✅，並在最上方「狀態」寫明完成到哪個階段。
