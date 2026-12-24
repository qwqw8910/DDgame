# 山中別館殺人事件 — 精緻化改造計畫書（REFINE_PLAN）

> 審視範圍：`server/mountain-lodge/*`、`vue-app/src/apps/mountain-lodge/**`，以及它用到的共用模組（`server/lib/gameNamespace.js`、`server/room/`、`vue-app/src/shared/**`）。
> 原則：沿用現有技術棧（Vue 3 + Tailwind + Socket.io + 既有 shared 元件），**不新增任何套件**。
> 優先級：**P0** = 上線前必修（會讓正式環境出錯或卡死）／**P1** = 明顯影響體驗或一致性／**P2** = 打磨與可維護性。

---

## 0. 總覽

| # | 優先級 | 維度 | 項目 |
|---|---|---|---|
| 3.1 | P0 | 韌性 | `SOLO_TEST = true` 前後端都還開著 |
| 3.2 | P0 | 韌性 | 傳牌中途有人離線，整局卡住，要等房主手動處理 |
| 3.3 | P0 | 韌性 | 一人主動離開或被踢，整局直接中止 |
| 2.1 | P1 | 流程 | 投票「可不可以改票」前後端規則不一致 |
| 2.2 | P1 | 流程 | 投票階段沒有時限 |
| 2.3 | P1 | 流程 | 自己的角色牌點開後一直開著，跟「防直播洩漏」的設計目的相反 |
| 2.4 | P1 | 流程 | 操作送出後沒有等待中狀態，可能連點重送 |
| 2.5 | P1 | 流程 | 備忘錄浮動按鈕蓋住手機底部的主要操作按鈕 |
| 1.1 | P1 | 視覺 | 入口頁（Figma 紙張風）和房間頁（霓虹卡片風）像兩個產品 |
| 1.2 | P1 | 視覺 | 原生 `confirm()` 破壞沉浸感（3 處） |
| 1.3 | P1 | 視覺 | 說明彈窗兩套、內容重複又不同步 |
| 3.4 | P1 | 韌性 | 暱稱長度限制兩處不同；暱稱重複時卡在死路畫面 |
| 3.5 | P1 | 韌性 | `publicLog` 已傳給所有人，前端卻只顯示自己的（資訊邊界模糊） |
| 4.1 | P1 | 架構 | 前後端重複常數（應改用 `server/protocol/*.json`） |
| 4.2 | P1 | 架構 | 房間頁自刻了 header、暱稱遮罩、阻擋畫面、觀戰列，沒用 shared/room 元件 |
| 1.4 ~ 1.8 | P2 | 視覺 | 結算文字一整段、空狀態、骨架、彈窗 a11y、寫死的色碼 |
| 2.6 ~ 2.8 | P2 | 流程 | 難度選單、偵探選目標、準備投票 |
| 3.6 ~ 3.9 | P2 | 韌性 | 計分阻塞推送、全票作廢文案、localStorage 累積、hash 解析 |
| 4.3 ~ 4.7 | P2 | 架構 | props 過多、composable 順序耦合、文案重複、toast 重複、雜項 |

**建議施工順序**：第 3 節 P0 → 4.1（常數統一，後面很多修改都依賴它）→ 2.1 / 2.2 / 2.4 → 1.1 / 1.2 / 1.3 / 4.2（一起做最省工）→ 其餘 P2。

---

## 1. 視覺一致性與微互動（UI/UX Polish）

### 1.1【P1】入口頁和房間頁是兩套視覺語言
- **涉及檔案**：`pages/MountainLodgeLobbyPage.vue`（scoped CSS 175–326 行）、`pages/MountainLodgeRoomPage.vue`、`components/LodgeLobbyPanel.vue`、`components/LodgeMyArea.vue`、`src/apps/mountain-lodge/styles/lodge-theme.css`
- **現況問題**：
  - 入口頁照 Figma「01_首頁」做：`Noto Serif TC` 襯線字、米白撕紙卡片 `#dddad7`、直角按鈕 `#212121`、無 emoji。
  - 進入房間後換成全站通用的 `game-card` / `btn-primary` / `neon-heading`：圓角、霓虹紫、黑體字、大量 emoji（`山中別館 🏚️`、`開始遊戲 🚀`、`加入房間 🚀`）。
  - 從入口按「建立房間」的那一刻，畫風斷掉，玩家會以為換了一個遊戲。
- **具體修改方案**：
  1. 在 `lodge-theme.css`（已有 `[data-app="lodge"]` 覆蓋機制）定義別館專屬 token：`--lodge-paper: #dddad7`、`--lodge-ink: #3c3c3c`、`--lodge-btn: #212121`、`--lodge-serif: 'Noto Serif TC', 'Songti TC', serif`。
  2. 在 `[data-app="lodge"]` 下覆寫 `.game-card` / `.btn-primary` / `.btn-secondary` / `.neon-heading` 的字體、圓角與配色，**不必逐元件改 class**，房間頁就會自動換成紙張與墨色風格。
  3. 標題與按鈕文案拿掉裝飾性 emoji（🚀、🔄、⏭️），保留功能性的圖示（🔒 鎖定、🔥 鍋爐室），讓懸疑調性一致。
  4. 入口頁 scoped CSS 裡寫死的色碼改用上面的 token（見 1.8）。

### 1.2【P1】原生 `confirm()` 破壞沉浸感
- **涉及檔案**：`pages/MountainLodgeRoomPage.vue:337`（離開房間）、`composables/useLodgeActions.js:21`（偵探指定）、`:25`（管家公開）
- **現況問題**：遊戲中最戲劇性的兩個瞬間（偵探出手、管家公開身份）跳出的是瀏覽器系統對話框，樣式醜、手機上還會顯示網址；其他遊戲（如 same-word）已經改用共用的 `useConfirm()`。
- **具體修改方案**：房間頁掛 `<ConfirmDialog />`，三處改為 `await confirm({ title, message, confirmText, danger: true })`。偵探的確認文字可以帶上目標地點名，按鈕文字寫「公開身份並指定」。

### 1.3【P1】說明彈窗有兩套，內容重複又不一致
- **涉及檔案**：`components/LodgeGuideModal.vue`（入口頁用）、`components/LodgeRoleGuide.vue` 加上 `MountainLodgeRoomPage.vue:28-37` 內嵌的故事 `GameGuideModal`（房間頁用）
- **現況問題**：
  - 故事背景在兩處各寫一份，用字不同（「賓客受主人邀請」和「你與幾位客人受主人邀請」）。
  - 角色介紹的 `ROLE_GUIDE` 合併邏輯（`img ?? GUEST_COLORS.yellow.img`）在兩個元件各寫一次。
  - 入口頁是紙張風的分頁彈窗，房間頁是霓虹風的單頁彈窗。
- **具體修改方案**：只保留 `LodgeGuideModal`，新增 `activeRoles` prop（顯示「本局出現」標籤）。房間頁 header 的 📜、🎭 改為 `openGuide('story')` / `openGuide('roles')`，然後刪除 `LodgeRoleGuide.vue` 和內嵌的故事區塊。

### 1.4【P2】結算原因是一整段長字串
- **涉及檔案**：`composables/useLodgeView.js:98-117`（`resultReason`）、`components/LodgeResultBanner.vue`
- **現況問題**：「偵探 X 直接指定。鍋爐室裡關了：…。殺人魔是 X（書房）；共犯是 Y；炸彈客是 Z（玄關）。」全部擠在一個 `<p>`，手機上要讀三四行才知道發生什麼事。
- **具體修改方案**：`resultReason` 改回傳結構化陣列 `[{ icon: '🔥', label: '鍋爐室', value }, { icon: '🔪', label: '殺人魔', value }, …]`，Banner 用 `<dl>` 兩欄排版；勝負標題下方第一行只放「為什麼贏」。

### 1.5【P2】等待狀態太單調（空狀態不足）
- **涉及檔案**：`components/LodgeMyArea.vue:34-36`、`components/LodgeBallots.vue:20`
- **現況問題**：非操作者在傳牌階段只看到一行「等待 X 傳牌…」，整個操作區幾乎是空的；開票階段「目前沒有人公開身份…」也只是一行灰字。
- **具體修改方案**：等待時顯示傳牌進度（`已傳 {{ publicLog.length }} / {{ order.length }}` 進度條，加上操作者的地點縮圖）。能不能顯示傳牌路線，要看 3.5 的決定。開票階段的空狀態加一個跟倒數同步的細進度條。

### 1.6【P2】進房後到收到第一包 state 之間是空白畫面
- **涉及檔案**：`pages/MountainLodgeRoomPage.vue:77`
- **現況問題**：`v-else-if="roomState.room && view"`：已經有 `room` 但還沒收到 `lodge:state` 時，所有分支都不成立，`<main>` 整個不渲染，只看得到 header。
- **具體修改方案**：補一個 `v-else-if="roomState.room"` 分支，顯示 4×2 盤面骨架（8 個 `rounded-xl bg-card-solid animate-pulse` 格子），版面不會跳動。

### 1.7【P2】彈窗缺少鍵盤與焦點處理
- **涉及檔案**：`components/LodgeReplayModal.vue`、`components/LodgeRevealModal.vue`、`components/LodgeGuideModal.vue:5`
- **現況問題**：回放和公開身份彈窗不能用 Esc 關閉、沒有焦點管理；`LodgeGuideModal` 的 `@keydown.esc` 綁在 overlay 上，焦點不在裡面時就沒作用。
- **具體修改方案**：開啟時 `focus()` 到關閉按鈕，用 `document` 層級的 keydown 監聽 Esc，關閉後焦點還給觸發按鈕。三個彈窗共用一個小的 `useModalA11y(openRef)` composable（寫在 lodge 內，不引入套件）。

### 1.8【P2】寫死色碼與死碼
- **涉及檔案**：`MountainLodgeLobbyPage.vue`（`#171717 / #212121 / #2c2c2c / #dddad7 / #3c3c3c / #eee / #d0cac4`）、`LodgeGuideModal.vue`（同一批色碼再寫一次）、`LodgeCard.vue:77`
- **現況問題**：同一組紙張色在兩個檔案重複；`LodgeCard.vue:77` 的 `showFace ? 'border-border-glow bg-card-solid' : 'border-border-glow bg-card-solid'` 兩邊相同，三元判斷沒有意義。
- **具體修改方案**：色碼改用 1.1 的 token；`LodgeCard` 那行簡化成固定 class。

---

## 2. 操作流程與人體工學（User Flow）

### 2.1【P1】投票規則前後端不一致：能不能改票？
- **涉及檔案**：`server/mountain-lodge/index.js:182`（註解寫「可改票」，`castVote` 也允許覆寫）、`composables/useLodgeActions.js:59`（投過就不能再選）、`components/LodgeMyArea.vue:100`（文案寫「確認後無法更改」）
- **現況問題**：UI 說不能改，伺服器卻接受重投。規則本身不清楚，惡意或連點的客戶端也能繞過 UI 改票。
- **具體修改方案（建議）**：**允許改票，直到全員投完自動開票為止**。符合實體桌遊「蓋牌前可以反悔」的手感，也減少誤觸焦慮。
  - 前端：`isSeatSelectable` 拿掉 `!view.value.me.myVote` 條件；已投時按鈕文字改為「改投『X』」，文案改成「全員投完前都可以改票」。
  - 如果決定**不能**改票，就在 `gameLogic.castVote` 加上 `if (game.votes[voterId]) throw new GameError('ALREADY_VOTED', …)`，並修正 index.js 的註解。兩邊必須擇一統一。

### 2.2【P1】投票階段沒有時限
- **涉及檔案**：`gameLogic.js:262`（`beginVoting` 設 `endsAt = null`）、`index.js:48-54`、`components/LodgeStatusBar.vue:17`
- **現況問題**：只要有一位在線玩家遲遲不投，全場就只能等房主按「強制開票」；房主本人也在猶豫時，整局就卡住。
- **具體修改方案**：新增 `VOTING_SECONDS = 60`（放進 protocol，見 4.1），`beginVoting` 設定 `endsAt`，`enterVoting` 掛 `setTimeout(() => endVoting(...))`。StatusBar 的投票階段同時顯示「已投 x/y」和倒數，最後 10 秒用 ruby 色並播 `beep`。

### 2.3【P1】自己的角色牌一點開就一直開著
- **涉及檔案**：`components/LodgeMyArea.vue:4`（`<LodgeCard peekable toggle />`）、`components/LodgeCard.vue` 開頭註解
- **現況問題**：`LodgeCard` 的設計是「按住偷看、放開蓋回，避免螢幕分享時洩漏」，但我的區域傳了 `toggle`，點一下翻開後就一直開著。玩家常用語音加分享螢幕，這是實際的洩漏風險。
- **具體修改方案**：我的區域拿掉 `toggle`，恢復按住偷看。如果擔心手機長按不好操作，保留 toggle 但加上自動蓋回：`LodgeCard` 新增 `autoHideMs` prop（預設 3000），翻開後計時蓋回。傳牌手牌（需要比對兩張）維持 toggle。

### 2.4【P1】送出操作後沒有等待中狀態
- **涉及檔案**：`composables/useLodgeActions.js`（`confirmPass` / `confirmVote` / `confirmAccuse` / `confirmButler`）、`components/LodgeMyArea.vue` 的各確認按鈕、房主控制按鈕（`MountainLodgeRoomPage.vue:160-167`）
- **現況問題**：按下後到伺服器推回新狀態之間，按鈕仍可點，也沒有視覺回饋；網路慢時玩家會連點，伺服器回 `NOT_YOUR_TURN` 之類的錯誤 toast，看起來像當機。
- **具體修改方案**：`useLodgeActions` 加一個 `pending` ref，送出時設為 `true`；收到下一次 `view` 變化（watch `view`）或 `state.error` 時清除，另加 5 秒保底逾時。按鈕綁 `:disabled="pending"`，文字改為「送出中…」並加上 `spinner`。

### 2.5【P1】備忘錄浮動按鈕蓋住主要操作
- **涉及檔案**：`components/LodgeNotes.vue:171`（`fixed bottom-4 right-4`）、`MountainLodgeRoomPage.vue:106`（手機版操作區在畫面下方 42%）
- **現況問題**：手機直式畫面下，「確認傳牌」「投給…」這類 `btn-full` 按鈕的右端剛好被「📝 備忘」蓋住；展開的備忘面板更會蓋掉整個操作區。
- **具體修改方案**：手機版把備忘入口移到 header 的 icon 列（和 📜 🎭 並排）；展開時改成從頂部滑下的面板，或在操作區上方 inline 展開，不遮操作按鈕。桌面版（`side:`）維持浮動按鈕。

### 2.6【P2】難度選單沒有反映目前人數
- **涉及檔案**：`components/LodgeLobbyPanel.vue:34-37, 48-55`
- **現況問題**：8 個 Level 全部可選，選了不符合目前人數的 Level，開始按鈕會變灰，玩家要自己讀小字才知道原因。
- **具體修改方案**：`<option>` 依目前人數標示「✓ 可開局」或「需 4–6 人」，不符合的選項放後面但仍可選（房主可能還在等人）。開始按鈕 disabled 時，按鈕正下方顯示原因（目前原因寫在按鈕上方，容易漏看）。

### 2.7【P2】偵探選目標的方式和投票不同
- **涉及檔案**：`components/LodgeMyArea.vue:63-75`、`composables/useLodgeActions.js:55-71`
- **現況問題**：投票、傳牌都是點盤面上的地點，偵探卻要在操作區的一排文字按鈕裡選，同一種行為有兩種操作模型。
- **具體修改方案**：偵探面板展開時，讓 `isSeatSelectable` 對 `detectiveTargets` 回傳 true，`selectSeat` 寫入 `accuseChoice`；操作區只留說明和確認按鈕。按鈕列保留給小螢幕當備援即可。

### 2.8【P2】討論提早結束只能靠房主
- **涉及檔案**：`index.js:180`、`LodgeMyArea.vue`
- **現況問題**：大家都討論完了，也只能等房主按「提前進入投票」或等倒數跑完。
- **具體修改方案**：新增 `ready-to-vote` 動作，過半在線玩家按下就自動進入投票；StatusBar 顯示「x 人想投票」。**注意**：這是公開資訊，不會洩漏身份。

---

## 3. 邊界條件與系統韌性（Edge Cases & Error Handling）

### 3.1【P0】`SOLO_TEST = true` 前後端都還開著
- **涉及檔案**：`server/mountain-lodge/gameLogic.js:23`、`vue-app/src/apps/mountain-lodge/data/constants.js:6`
- **現況問題**：正式環境可以 1 人開局，各 Level 的最少人數全部失效；入口頁的人數選單出現「1 人（單人試玩）」。兩個旗標要手動同步，一邊忘了改就會前後端判斷不一致（前端讓你按開始，伺服器回錯誤）。
- **具體修改方案**：
  - 伺服器改讀 `process.env.LODGE_SOLO_TEST === '1'`，預設 `false`。
  - 前端**不再自己持有這個旗標**：`buildView` 多回傳 `minPlayers` / `maxPlayers`（依 level 算好），`LodgeLobbyPanel` 直接用；入口頁的人數選單改讀 `import.meta.env.VITE_LODGE_SOLO_TEST`，或乾脆固定 3–6。
  - 在 integration test 加一條：未設環境變數時，1 人開局要丟 `NOT_ENOUGH`。

### 3.2【P0】傳牌中途有人離線，整局卡住
- **涉及檔案**：`server/mountain-lodge/index.js:121-130, 168-177`、`gameLogic.js:248`（`autoPlay`）
- **現況問題**：輪到的人斷線後，必須等房主手動按「代 X 隨機傳牌」。如果房主就是斷線的人，要等 30 秒轉移房主（`server/room/index.js:402`），新房主還得看懂這顆按鈕。其他人在這段時間不知道要等多久。
- **具體修改方案**：在 `onPlayerLeft(reason === 'disconnect')` 時，如果離線者是 `game.actorId`，掛一個 `game._afkTimer`（例如 20 秒；放 protocol）。到期時如果仍離線就呼叫 `L.autoPlay`，然後 `enterDiscussion` 或 `pushState`；重連時（`onPlayerJoined`）清掉計時器。前端 StatusBar 顯示「X 已離線，{{ n }} 秒後自動代傳」。房主按鈕保留，作為立即處理的選項。

### 3.3【P0】一人主動離開或被踢，整局直接中止
- **涉及檔案**：`server/mountain-lodge/index.js:132-136`、`MountainLodgeRoomPage.vue:17-19`（RoomPlayerPanel 的踢人功能遊戲中仍可用）
- **現況問題**：一場局要 10 分鐘以上，任何一人按「離開」（或房主誤踢）就讓全員回大廳。目前唯一的防線是一個原生 `confirm()`。
- **具體修改方案**：
  1. 遊戲進行中把「離開」視為**永久離線**：沿用 3.2 的自動代傳；投票時 `isVotingComplete` 本來就只看在線玩家，不用改；`nameOf` 顯示「（已離開）」已經有處理。只有剩下少於 2 位在線玩家時才中止。
  2. 遊戲進行中，`RoomPlayerPanel` 的踢人按鈕對參賽者停用（或改成二次確認並提示「本局會中止」）。
  3. 中止時的 notice 帶上是誰離開：「XXX 離開了房間，本局中止」。

### 3.4【P1】暱稱長度不一致；暱稱重複時進入死路
- **涉及檔案**：`MountainLodgeLobbyPage.vue:57, 75`（`maxlength="8"`）、`MountainLodgeRoomPage.vue:70`（`maxlength="12"`）、`:50`（`state.error && !roomState.room` 一律顯示「無法進入房間」）
- **現況問題**：從分享連結直接進房的人可以取 12 字暱稱，在盤面格子上會被截斷；伺服器因為暱稱重複而拒絕時，玩家只能「回到入口」重來，還會遺失房號。
- **具體修改方案**：改用 `shared/components/room/RoomNicknameGate.vue`（same-word 已在用，支援 `server-error` 讓玩家就地改名），長度統一成 8（放進 protocol）。

### 3.5【P1】`publicLog` 的資訊邊界不明確
- **涉及檔案**：`gameLogic.js:417`（`publicLog` 推給所有人，包含觀戰者）、`MountainLodgeRoomPage.vue:174-182`（只顯示自己的）、`useLodgeView.js:27`
- **現況問題**：註解說「進行中只顯示自己的動作」，但完整的誰傳給誰其實已經送到每個瀏覽器，打開 DevTools 就看得到。設計上要嘛是公開資訊，要嘛不該送出，現在兩邊都不是。
- **具體修改方案（二擇一，需要設計決定）**：
  - **A（建議，符合實體桌遊）**：傳牌對象是公開的（大家看得到你把牌遞給誰），就在盤面上畫傳牌箭頭或編號，同時解決 1.5 的空狀態。
  - **B**：如果要保密，`buildView` 只給 `publicLog.filter(l => l.from === viewerId || l.to === viewerId)`，觀戰者給空陣列；音效改看 `actorId` 變化（`useLodgeCues.js:515` 目前依賴 publicLog 長度）。

### 3.6【P2】結算推送被 DB 寫入阻塞
- **涉及檔案**：`index.js:70-77`（`await kit.awardScores` 之後才 `pushState`）、`server/lib/gameNamespace.js:116-129`（逐位玩家依序 `await`）
- **現況問題**：DB 很慢時，全場會停在投票或開票畫面好幾秒，才突然跳到結算。
- **具體修改方案**：`resolveGame` 之後**先 `pushState`**，再非同步 `awardScores(...).catch(logFinish)`（勝場數會由 `ROOM_PLAYERS_UPDATED` 另外更新）。`awardScores` 內改用 `Promise.all` 平行寫入。

### 3.7【P2】票全被作廢時，結算文案寫錯
- **涉及檔案**：`useLodgeView.js:113-115`
- **現況問題**：`boilerIds` 為空就顯示「沒有人投票，鍋爐室是空的」；但律師作廢唯一一票、或全員都沒投，也會走到這裡，文案不正確。
- **具體修改方案**：依 `Object.keys(r.votes).length` 和 `r.voidedVoterIds` 分成三種文案：沒有人投票／所有有效票都被作廢／（理論上不會發生的）其他情況。

### 3.8【P2】備忘錄的 localStorage 只增不減
- **涉及檔案**：`composables/useLodgeNotes.js:554`
- **現況問題**：每個房號、每一局都會留下一個 `lodge-notes:ROOM:N` key，永遠不會清除。
- **具體修改方案**：寫入時順便掃描 `lodge-notes:` 前綴，只保留最近 10 筆（key 裡加時間戳，或另存一份索引陣列）。

### 3.9【P2】入口頁自己解析 hash
- **涉及檔案**：`MountainLodgeLobbyPage.vue:137-140`
- **現況問題**：手動 `window.location.hash.split('?')`，router 模式改了就會壞；房號也沒有字元檢查。
- **具體修改方案**：改用 `useRoute().query.room ?? query.id`，並用 `/^[A-Z0-9]{6}$/` 驗證，不合法就忽略並 toast。

---

## 4. 架構整潔度（Code Quality）

### 4.1【P1】前後端重複常數 → 改用 `server/protocol/mountain-lodge.json`
- **涉及檔案**：`gameLogic.js:23-63` 對照 `constants.js:6-8, 65-71, 104`；`LodgeLobbyPanel.vue:79`（`REVEAL_SECONDS = 20` 寫死）；`LodgeGuideModal.vue:103`（「約 3 分鐘」寫死）；`useLodgeView.js:46`（`ABILITY_PHASE` 和伺服器的 `DISCUSSION_ROLES` / `REVEAL_ROLES` 重複）
- **現況問題**：`SOLO_TEST`、`MAX_PLAYERS`、`LEVEL_PLAYERS`、`DISCUSSION_CHOICES`、`PASS_LOCK_SECONDS`、`REVEAL_SECONDS` 和能力發動階段都是兩份，各自標註「請與另一邊同步」。改規則時很容易漏改一邊。
- **具體修改方案**：比照 same-word（commit `a5379ec` 已建立 `server/protocol/same-word.json`），新增 `server/protocol/mountain-lodge.json`，內容包含 `maxPlayers`、`levels`、`levelPlayers`、`levelRoles`、`discussionChoices`、`passLockSeconds`、`revealSeconds`、`votingSeconds`、`nicknameMax`、`abilityPhase`。伺服器 `require`，前端 `import`，然後刪掉兩邊的重複定義。說明文字裡的秒數、分鐘數一律從這份檔案讀。

### 4.2【P1】房間頁自刻共用元件
- **涉及檔案**：`MountainLodgeRoomPage.vue:5-25`（header）、`:50-57`（被踢 / 無法進入）、`:60-75`（暱稱遮罩）、`:88-92`（觀戰列）
- **現況問題**：`shared/components/room/` 已經有 `RoomHeader`、`RoomBlocked`、`RoomNicknameGate`、`RoomSpectatorBar`，same-word、werewolf、quoridor、dots-boxes、know-me 都在用；只有別館自己刻一份。共用元件的修正（例如暱稱重複處理）別館都拿不到。
- **具體修改方案**：換成共用元件，透過 slot 放別館專屬的 header 按鈕（音效、說明、備忘）；別館外觀交給 1.1 的 `[data-app="lodge"]` 覆蓋。預估可以從房間頁刪掉約 60 行。

### 4.3【P2】`LodgeMyArea` 收 21 個 props、3 個 v-model
- **涉及檔案**：`MountainLodgeRoomPage.vue:147-157`、`components/LodgeMyArea.vue:113-124`
- **現況問題**：一個元件包辦傳牌、四種能力、管家離場牌和投票，props 全部從頁面一路往下傳；`nameOf`、`locationOf`、`targetName` 這類工具函式在 Ballots、StatusBar、MyArea 各傳一次。
- **具體修改方案**：
  - 頁面用 `provide('lodge', { ...game, ...actions })`，子元件用 `inject('lodge')`（Vue 內建，不加套件）。
  - 拆成 `LodgePassPanel`、`LodgeAbilityPanel`、`LodgeVotePanel`，`LodgeMyArea` 只負責排版和顯示我的牌。

### 4.4【P2】composable 有隱性的呼叫順序耦合
- **涉及檔案**：`MountainLodgeRoomPage.vue:286-308`（註解：「呼叫順序有相依性」）、`composables/useLodgeCues.js:472`
- **現況問題**：`useRevealQueue(game)`、`useLodgeCues({ ...game, ... })`、`useLodgeActions({ ...game, ... })` 都靠展開同一個大物件，誰依賴誰只有註解說明，調換順序就會在 watch 建立時拿到 `undefined`。
- **具體修改方案**：做一個 `useLodgeRoom()` 組合函式，內部固定好建立順序，回傳一個 context，同時當作 4.3 的 provide 值。頁面只呼叫這一個函式。

### 4.5【P2】「公開身份」的文案有兩套產生器
- **涉及檔案**：`useLodgeView.js:61-69`（`revealText`）、`constants.js:108-113`（`REVEAL_EVENTS`）
- **現況問題**：同一個事件，列表用 `revealText`，彈窗用 `REVEAL_EVENTS`，措辭已經不一樣（「作廢 X 的 1 票」和「但沒有票可以作廢」）。新增角色時要改兩處。
- **具體修改方案**：`REVEAL_EVENTS[kind]` 同時回傳 `{ title, text, short, tone }`，`revealText` 改成 `REVEAL_EVENTS[r.kind](...).short`。

### 4.6【P2】Toast 邏輯每頁複製一份
- **涉及檔案**：`MountainLodgeLobbyPage.vue:124-130`、`MountainLodgeRoomPage.vue:265-271`（其他遊戲也一樣）
- **具體修改方案**：抽出 `shared/composables/useToast.js`（ref、計時器、`onUnmounted` 清理）和 `shared/components/AppToast.vue`，先在別館兩頁換上，其他遊戲之後再跟進。

### 4.7【P2】雜項
- `'lodge-room'` 字串寫死：`MountainLodgeRoomPage.vue:179`、`LodgeReplay.vue:241` → 改用 `LODGE_ROOM_ID`。
- `LodgeBoiler.vue:42` 的 `:key="i"` → 改用 `c.id`。
- `LodgeReplay.vue` 自己重做了 `nameMap`、`locationName`，和 `useLodgeView` 的 `nameOf`、`locationOf` 重複 → 4.3 之後改用 inject。
- 測試：`server/tests/integration/mountain-lodge.test.js` 補上 3.1（非 solo 的人數下限）、3.2（離線自動代傳）、3.3（離開不中止）、2.1（改票規則）、2.2（投票逾時）的案例。

---

## 5. 驗收清單（完成後逐項確認）

- [x] 未設環境變數時，3 人以下無法開局；前端人數下限顯示來自伺服器
- [x] 傳牌者斷線 20 秒後自動代傳，全員看得到倒數
- [x] 遊戲中一人離開，其餘玩家可以把局玩完
- [x] 改票規則前後端一致；投票有倒數
- [x] 我的角色牌不會一直開著
- [x] 每個送出按鈕都有「送出中」狀態，連點不會出現錯誤 toast
- [x] 手機直式畫面下，備忘按鈕不遮任何操作按鈕
- [x] 入口頁 → 房間頁風格一致；全遊戲沒有原生 `confirm()`
- [x] 說明彈窗只剩一套
- [x] `server/protocol/mountain-lodge.json` 是唯一的規則常數來源

> 實作備註（2026-12，分支 `feat/mountain-lodge-refine`）：以上由自動化測試、`vite build` 與 SSR 冒煙渲染驗證；視覺風格、手機版面、按住偷看等仍需實機瀏覽器確認。
> 決策：2.1 允許改票（投完前）；3.5 採 A（傳牌路線公開，盤面標「第N手」並列出路線）；2.3 自己的牌改為按住偷看；3.1 `LODGE_SOLO_TEST=1`（伺服器）／`VITE_LODGE_SOLO_TEST=1`（入口頁人數選單）；投票 60 秒、離線代傳 20 秒、暱稱 8 字，皆在 `server/protocol/mountain-lodge.json`。
