# 全專案整理計畫

> 2026-12-24 盤點，基準是 `main` 的 `f46f30f`（PR #156 合併後）。行號以這個版本為準。
> 所有階段都已完成（2026-12-24）。還沒處理的只剩 1-1 的待決定事項，以及階段 5 結尾列出的兩個既有問題。

## 結論

架構不用重來：App 之間沒有互相 import，前後端的共用框架也已經有了。主要問題是**共用工具做好後，較早的 App 沒有搬過去**，所以同一段流程有很多份，修一個 bug 要改好幾處。

處理原則：

- 每個階段一條分支、一個 PR，從最新的 `origin/main` 切出。階段 2～5 可以再細分成更小的 PR。
- 搬移時不改行為、不改畫面、不改 socket 事件名稱與 localStorage key。
- 先搬最小的 App，確認共用工具夠用，再搬大的。

## 進度

- [x] 階段 1：修斷線問題、加 PR 自動測試
- [x] 階段 2：小型重複收成共用
  - [x] 後端：`GameError`、`shuffle`、測試用假 DB、房間 hooks 預設值
  - [x] 前端：Toast、深淺色切換、固定深色、音效開關按鈕、點外面／Esc 關閉
- [x] 階段 3：房間頁進出流程統一用 `useRoomEntry`
  - [x] 點格棋（含原生 `confirm()` 換成 `ConfirmDialog`）
  - [x] 步步為營（`useRoomEntry` 加上 `onError`；棋盤快捷鍵在確認視窗開著時停用）
  - [x] 同詞相遇（`useRoomEntry` 加上選用的 `maxFromUrl`）
  - [x] 山中別館（`useRoomEntry` 加上選用的 `noticeMs`）
  - [x] 狼人殺（含原生 `confirm()` 換成 `ConfirmDialog`）
  - [x] 甜點守衛戰（保留自己的外觀；`useRoomEntry` 加上重試與選用的 `toastMs`、`onNotice`）
  - [x] 劇本殺、懂我再說的房間頁：原生 `confirm()` 換成 `ConfirmDialog`
- [x] 階段 4：狼人殺音效、CSS 搬移
  - [x] 狼人殺音效改用 `createSoundscape`（不經過壓縮器，聲音與原本相同）
  - [x] 甜點守衛戰、山中別館、默契字囊團的 CSS 移回各自的 App（主 CSS gzip 40.8KB → 31.2KB）
- [x] 階段 5：三個舊 App 接上共用框架、拆大檔
  - [x] 補整合測試：懂我再說、字元風暴（各 8 個），加進 PR 自動測試
  - [x] 懂我再說、字元風暴：前端改用 `createGameClient`、後端改用 `createGameNamespace`（事件名稱不變；兩個工廠都支援沒有前綴的事件）
  - [x] 分帳：只共用 socket 建立與重連（新增 `createGameSocket`），後端不動
  - [x] 五個大檔拆開，拆出的程式檔都在 200 行以內；`useRoom` 斷線時移除頁面監聽器；清掉 `cs-layout.css` 沒人用的 class
- [x] 文件與規範

---

## 階段 1：先修會影響使用者的

### 1-1 甜點守衛戰按瀏覽器返回鍵不會斷線

- **位置**：`vue-app/src/apps/gem-td/pages/GemTdRoomPage.vue:642` 的 `onUnmounted` 只清計時器，沒有呼叫 `disconnect()`。點格棋、步步為營、同詞相遇、狼人殺、山中別館、懂我再說、分帳的房間頁都有。
- **影響**：人離開頁面後連線還在，伺服器仍算他在線。`server/gem-td/index.js:207` 用在線玩家判斷是否全員準備，其他人可能會一直等他。
- **狀態**：讀程式碼得出，尚未在瀏覽器重現。先重現再修。
- **做法**：在 `onUnmounted` 加 `disconnect()`。`useGemTd()` 只有房間頁在用，不影響大廳。
- **驗收**：兩個瀏覽器進同一房，一邊按返回鍵，另一邊立刻看到對方離線，按準備後可以開波；重新進房能接回原本的位置。

字元風暴的房間頁（`CharacterStormRoomPage.vue:918`）也沒有在卸載時斷線，但那裡有註解說明是刻意的。**待決定**：是否跟其他遊戲統一。

### 1-2 PR 自動測試

- **現況**：`.github/workflows/deploy.yml` 在推到 `main` 時只做 build 就部署，沒有跑測試。
- **做法**：新增 `.github/workflows/test.yml`，在 `pull_request` 時執行，分成互相獨立的 job 平行跑：
  1. 後端單元測試：`server/` 下 `npm ci`、`npm run test:unit`
  2. 後端整合測試：用 matrix 分成三組，每組 `node --test --test-force-exit --test-concurrency=1 <檔案…>`
     - `gem-td`（單獨一組，約 30 秒，最慢）
     - `same-word`、`werewolf`、`mountain-lodge`
     - `room`、`dots-boxes`、`quoridor`、`script-murder`、`split-bill`、`socket-guard`
  3. 前端：`vue-app/` 下 `npm ci`、`npm run build`
- **注意**：
  - 要用 Node 22。測試指令的 glob 需要 Node 21 以上，`deploy.yml` 目前是 20。`server/package.json` 的 `engines`（`>=18`）也一起修正。
  - `room.test.js` 偶爾會連線逾時（`server/tests/README.md` 有記錄），失敗先看是不是這個。
  - 整合測試用隨機 port 與假 DB，不需要任何 secret。
- **合併後**：在 GitHub 的 branch protection 把這些 job 設為 `main` 的必要檢查，否則測試失敗仍然可以合併。

### 1-3 確認管理 API 的來源 IP 取法

`server/lib/adminAuth.js` 的 `clientIp()` 要對照 Render 的代理設定，確認取到的是真正的來源 IP，並補一個單元測試。

---

## 階段 2：小型重複（低風險，先做）

| 項目 | 目前重複的位置 | 做法 |
|---|---|---|
| Toast | 手寫計時器：字元風暴（大廳、房間）、點格棋、步步為營、同詞相遇、懂我再說（房間、AdminPage）、分帳（大廳、房間）、狼人殺 `useWwToast.js` | 改用 `shared/composables/useToast.js` 與 `shared/components/AppToast.vue` |
| 深淺色切換 | 手寫 `toggleTheme`：首頁、字元風暴（大廳、房間）、分帳（大廳、房間）、AdminPage | 改用 `shared/composables/useTheme.js` |
| 固定深色 | `mountain-lodge/composables/useLodgeDarkTheme.js`、`werewolf/composables/useWerewolfDarkTheme.js` | 改用 `createForcedTheme({ app: 'lodge' })`、`createForcedTheme({ app: 'werewolf' })`。`lodge` 這個名稱不能改，`lodge-theme.css` 靠它選取 |
| 音效開關按鈕 | `DbSoundButton`、`QdSoundButton`、`SwSoundButton` 只差 import 的音效模組 | 新增 `shared/components/room/RoomSoundButton.vue`，由 props 傳入 `muted`，點擊發出 `toggle` |
| 點外面／Esc 關閉 | `CsRoomMenu`、`CsVolumePanel`、`GemVolumePanel`、`LodgeSoundPanel`、`SmSoundPanel`、`WolfSoundPanel` | 新增 `shared/composables/useDismiss.js`（傳入 `open` 與根元素 ref）。只抽行為，各面板保留自己的外觀 |
| `GameError` | 後端 7 個遊戲各定義一次，內容相同 | 新增 `server/lib/gameError.js`；各遊戲仍從原本的模組匯出，呼叫端不用改 |
| `shuffle` | 山中別館、狼人殺、劇本殺各一份 | 新增 `server/lib/shuffle.js`，保留 `rng` 參數，測試才能固定亂數 |
| 測試用假 DB | 7 個整合測試檔只有兩種版本：點格棋、甜點守衛戰、步步為營、同詞相遇、劇本殺相同；狼人殺、山中別館相同 | 抽到 `server/tests/helpers/`。`room`、`socket-guard`、`split-bill` 的版本沒有比對過，先不動 |
| 後端房間 hooks | 點格棋、步步為營、同詞相遇的 `onPlayerJoined`、`onSpectatorUpgraded`、`sync` 相同 | 放進 `server/lib/gameNamespace.js` 當預設值，遊戲可以覆寫。先確認山中別館、狼人殺、劇本殺、甜點守衛戰原本沒定義的 hook 不會因此改變行為 |

**驗收**：後端測試全過；每個動到的頁面在深色、淺色各看一次，確認 toast、音效開關、面板關閉正常。

---

## 階段 3：房間頁進出流程

`vue-app/src/shared/composables/useRoomEntry.js` 已經包好「從網址進房、補暱稱、toast、複製連結、離開」，但只有劇本殺在用。其他房間頁各有一份 `joinWithNickname`、`goLobby`、`goHome`、`handleCopyLink` 與 `onMounted`。1-1 的斷線問題就是這樣漏掉的。

先擴充 `useRoomEntry`，再搬：

1. **最多人數**：同詞相遇、甜點守衛戰會從網址的 `max` 帶入，入口頁可選人數的遊戲傳 `maxFromUrl: true`。（已完成）
2. **自訂錯誤處理**：同詞相遇在書寫與接句時，把 `WORD_USED` 等錯誤顯示在輸入框下方，不跳 toast。用 `onError`，回傳 `true` 就不跳。（已完成）

搬移順序，每個 App 一個 PR：

1. 點格棋（最接近現有介面）
2. 步步為營
3. 同詞相遇
4. 山中別館、狼人殺
5. 甜點守衛戰（有自己的暱稱畫面與重試按鈕，最後做；只共用流程，不套共用外觀）

同時可以把房間頁的瀏覽器原生 `confirm()` 換成 `useConfirm` 與 `ConfirmDialog`：點格棋、步步為營、懂我再說、劇本殺、狼人殺原本用原生的。（已完成）

玩家列表的踢出、移交房主也會跳原生 `confirm()`，搬的時候把 `useConfirm()` 傳給 `RoomPlayerPanel` 的 `confirm-fn`。

**已修正**：等待室踢人不再受最低人數限制（原本點格棋的房主永遠踢不掉人，其他遊戲剛好剩最低人數時也一樣）。遊戲開始後維持原規則。

**每個 App 的驗收**：

- 建房後網址沒有 `create=1`，重新整理會回到同一房
- 用邀請連結進房；沒有暱稱時會要求輸入；暱稱重複時可以換一個
- 被踢出、房間不存在時有說明，可以回大廳
- 按離開與按瀏覽器返回鍵，其他人都會看到正確狀態

---

## 階段 4：音效與 CSS

### 4-1 狼人殺音效

`werewolf/composables/useWwSound.js`（276 行）的偏好、解鎖、音量、合成工具，和 `shared/composables/createSoundscape.js` 幾乎相同，約 130 行。

- 先擴充 `createSoundscape`：環境音要能附帶停止時的清理函式，也要能取得環境音頻道的音符工具。狼人殺的蟲鳴、鳥鳴靠計時器隨機播放，目前的介面只能回傳音源。
- 保留 localStorage key `ww-sound`、原本的預設音量，以及「音效不能洩漏誰有能力」的規則（見檔案開頭註解）。
- 共用版的輸出經過壓縮器，狼人殺原本沒有。（已完成：加上 `compress: false`、`fadeIn`、`fadeOut` 選項，離線算出的波形與舊版一致）

### 4-2 遊戲專屬 CSS 移回 App

`gem-td.css`（655 行）、`components-character-storm.css`（277 行）、`lodge-theme.css`（157 行）目前由 `main.css` 匯入，所有人都會下載。全站 CSS 是 240KB（gzip 約 40KB）。

- 改成由各 App 自己匯入，寫法參考 `script-murder/composables/useSmTheme.js`。
- 有用到 `@apply` 或 `@layer` 的檔案，拆出去後要加 Tailwind 的 `@reference`。
- 匯入順序就是覆蓋順序，一次搬一個 App，搬完逐頁比對深色、淺色、手機、電腦的畫面。
- 默契字囊團那份混了其他頁面也用的規則（手機整頁捲動、返回鍵、猜測狀態列…），留在 `assets/styles/components-page.css`。
- `cs-layout.css` 有一批沒有元件使用的 class（`cs-left-panel`、`cs-player-list-*`、`phase-flash*` 等），這次只搬移沒有刪，階段 5 拆字元風暴時一起清。

---

## 階段 5：舊 App 與大檔案（風險最高）

懂我再說、字元風暴、分帳沒有使用 `createGameClient` 與 `createGameNamespace`，各自建立 socket 和重連。

1. **先補整合測試**：懂我再說、字元風暴沒有自己的整合測試檔。至少涵蓋完整一局、斷線重連、房主離開、觀戰者。
2. **先前端、後後端**：前端先接 `createGameClient`，伺服器的事件名稱不動，避免部署時新舊版本不相容。懂我再說的事件沒有前綴（例如 `start_game`），需要先決定工廠要不要支援。
3. **分帳不要硬套**：它的資料存在資料庫，不是記憶體裡的一局遊戲。只共用 socket 建立與重連即可。

拆檔對象（目標是一個檔案一個職責，盡量 200 行以內）：

| 檔案 | 行數 | 建議拆法 |
|---|---|---|
| `character-storm/pages/CharacterStormRoomPage.vue` | 927 | 階段畫面拆元件；倒數、特效、結果卡拆 composable |
| `server/werewolf/gameLogic.js` | 924 | 仿照 `server/gem-td/logic/`：大廳、夜晚、發言、投票、視圖 |
| `server/character-storm/index.js` | 905 | 資料存取、計時、回合流程分開，`index.js` 只留事件 |
| `split-bill/pages/SplitBillRoomPage.vue` | 755 | 五個頁籤各一個元件 |
| `server/know-me/index.js` | 735 | 資料存取與回合流程分開 |

另外，`shared/composables/useRoom.js` 在 `document` 與 `window` 上註冊的監聽器沒有移除，每次重新建立 socket 都會多一組。目前有條件擋住，不會造成錯誤，接框架時一起補上清理。（已完成）

**搬移時發現、還沒修的既有問題**（修了會改變行為，另開 PR）：

- 字元風暴入口頁選的「主題」與「間諜」沒有生效：`server/room/index.js` 的 `room:create` 沒有把 `options` 存進房間快取，遊戲端讀不到。進房後由房主改主題是正常的。
- 分帳按「離開帳本」時沒有等伺服器確認就斷線，而且先清掉房號才移除「最近帳本」，所以那筆紀錄會留著（`split-bill/composables/useBillActions.js` 的 `leave`）。

字元風暴的房間頁仍維持「離開頁面不主動斷線」，見 1-1 的待決定事項。

---

## 文件與規範

- [x] `docs/STRUCTURE.md` 的 App 清單補上：`dots-boxes`、`ladder`、`quoridor`、`same-word`、`script-murder`、`split-bill`、`webp-compress`
- [x] 前端目錄圖補上：`ladder`、`same-word`、`split-bill`
- [x] 後端目錄圖補上：`dots-boxes`、`quoridor`、`same-word`、`script-murder`、`split-bill`
- [x] 規範原本禁止 `<style scoped>`，但有 37 個檔案在用。已改成「優先用 Tailwind，動畫與複雜選擇器可以用 scoped」，既有檔案不用特地改寫
- [x] 順手修正：App 清單的狀態與 `manifest.js` 對齊；根目錄、`vue-app/`、`server/` 的 README 補上漏掉的 App，移除前端直連 Supabase 的舊說明

## 不做的事

- 不合併各遊戲的規則邏輯。點格棋和步步為營看起來像，但人數、離場與結算規則不同。
- 不強迫甜點守衛戰使用共用的房間外觀。

## 盤點時的測試結果（Windows，本機）

- 後端單元測試 476 個、整合測試 98 個全部通過
- 前端 `vite build` 成功
- 沒有在瀏覽器實際操作

## 在新電腦開始

```bash
git clone https://github.com/qwqw8910/DDgame.git
cd DDgame
npm ci
npm ci --prefix server
npm ci --prefix vue-app
# 依 server/.env.example、vue-app/.env.example 建立兩個 .env（內容不在 git 裡，要自己帶過去）
npm run dev
```

然後從階段 1 開始。用 Claude Code 的話可以直接說：「照 `docs/refactor-plan.md` 做階段 1」。
