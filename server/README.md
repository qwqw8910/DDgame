# 甜甜的小秘密 — 後端伺服器

Socket.io + Express 即時遊戲伺服器，搭配 Supabase 作為資料庫。模組結構見 [`../docs/STRUCTURE.md`](../docs/STRUCTURE.md)；共用房間模組見 [`room/README.md`](room/README.md)。

下方「Socket.io 事件總覽」僅涵蓋「懂我再說」（`know-me/index.js`）；其他遊戲的事件定義在各自的 `index.js`（`character-storm/`、`mountain-lodge/`、`gem-td/`、`same-word/`、`dots-boxes/`、`quoridor/`、`werewolf/`、`script-murder/`、`split-bill/`）。

### 架構速覽

| 位置 | 內容 |
|------|------|
| `server.js` | 入口：Express / Socket.io 初始化與**遊戲註冊表 `GAMES`**（新增遊戲在這裡加一行） |
| `lib/gameNamespace.js` | 房間制遊戲的共用框架：每人視圖推送、`<prefix>:error` 回報、房主檢查、勝場計分、封存清理。新遊戲的 `index.js` 只寫 hooks 與 actions（範例：`dots-boxes/index.js`） |
| `lib/socketGuard.js` | 每條連線的限流（預設 40 個事件爆量、每秒補 20）與 payload 結構檢查；由 `room` 模組在 connection 時自動安裝，違規回 `room:error`（`RATE_LIMITED` / `BAD_PAYLOAD`） |
| `lib/gameSnapshots.js`、`lib/gameResume.js` | 遊戲進度存檔：狀態變動後 1 秒內存進 `game_snapshots`，關機前再存一次，重啟後接回同一局。要先執行 `sql/004_game_snapshots.sql`；沒有這張表時遊戲照常，只是重啟會回到大廳。甜點守衛戰還不支援 |
| `lib/processGuard.js` | 漏接的錯誤只記錄，不讓所有房間一起斷線；收到 `SIGTERM` 時存檔後才結束 |
| `lib/adminAuth.js` | 管理 API 的密碼驗證（`x-admin-password`，每 IP 15 分鐘最多錯 10 次） |
| `protocol/room.json` | 前後端共用的房間事件名稱與錯誤碼（前端以 `@protocol/room.json` 讀取，見 `protocol/README.md`） |
| `room/` | 共用房間模組（建房、加入、身分核對、重連、觀戰、房主轉移） |
| `sql/` | 需要手動在 Supabase 執行的 SQL（`003_revoke_anon_writes.sql` 收回前端 anon key 的寫入權限；`004_game_snapshots.sql` 建立遊戲進度存檔表） |

---

## 本機開發

```bash
cd server
cp .env.example .env   # 填入 Supabase 設定
npm install
npm run dev            # 使用 node --watch 自動重啟
```

伺服器預設在 `http://localhost:3000` 啟動。

### 測試

```bash
npm test               # 單元＋整合測試，不需要 .env
```

測試都在 `tests/`（`unit/`、`integration/`、`manual/`），規則見 [tests/README.md](tests/README.md)。

---

## 環境變數說明

| 變數 | 說明 |
|------|------|
| `SUPABASE_URL` | Supabase 專案 URL |
| `SUPABASE_SERVICE_KEY` | Service Role Key（Settings → API → service_role）|
| `CORS_ORIGIN` | 前端來源，多個用逗號分隔 |
| `PORT` | 伺服器 Port（預設 3000，Render 會自動注入）|
| `CS_WEEKDAY_MODE` | 題庫模式：`fixed` 或 `auto` |
| `CS_WEEKDAY_OVERRIDE` | 固定題庫星期（0=日...6=六），`fixed` 模式生效 |
| `CS_ADMIN_PASSWORD` | 默契字囊團題庫管理密碼（未設定則停用） |
| `KM_ADMIN_PASSWORD` | 懂我再說題庫管理密碼（`/admin` 頁）；未設定時沿用 `CS_ADMIN_PASSWORD`，兩者都沒設則停用 |

> ⚠️ **使用 `service_role` key**，可繞過 RLS，請勿在前端使用。前端已不直接連 Supabase；部署後建議執行 `sql/003_revoke_anon_writes.sql` 收回 anon 的寫入權限。

---

## 七天題庫（Character Storm）

目前後端已支援 `character_storm_words.weekday_bank`：
- `0=週日`
- `1=週一`
- `2=週二`
- `3=週三`
- `4=週四`
- `5=週五`
- `6=週六`

### 目前設定（依需求）
- 預設鎖定週二題庫：
   - `CS_WEEKDAY_MODE=fixed`
   - `CS_WEEKDAY_OVERRIDE=2`

### 遷移現有資料庫
請在 Supabase SQL Editor 執行：

`server/character-storm/sql/weekday-bank-migration.sql`

執行後會：
1. 新增 `weekday_bank` 欄位。
2. 將現有所有題目先設為週二（`2`）。
3. 建立 weekday 索引。

---

## 部署到 Render（免費）

1. 前往 [render.com](https://render.com) → **New Web Service**
2. 連結 GitHub repo，設定：
   - **Root Directory**: `server`
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
3. 加入環境變數（同上）

> ⚠️ Render 免費方案有 **冷啟動**（閒置 15 分鐘後第一次請求約等 30 秒）

---

## Socket.io 事件總覽

### 前端 → 伺服器

| 事件 | 資料 | 說明 |
|------|------|------|
| `join_room` | `{ roomId, playerId }` | 加入房間頻道 |
| `toggle_ready` | — | 切換準備狀態 |
| `start_game` | — | 房主開始遊戲 |
| `select_topic` | `{ topicId }` | 被猜者選主題 |
| `submit_answer` | `{ answer }` | 被猜者提交答案（私下） |
| `submit_guess` | `{ guess }` | 其他玩家提交猜測 |
| `reveal_round` | — | 房主手動觸發揭曉 |
| `next_round` | — | 房主進行下一回合 |
| `end_game` | — | 房主結束遊戲 |
| `restart_game` | — | 房主重新開始 |
| `kick_player` | `{ targetPlayerId }` | 房主踢人 |
| `set_online` | `{ isOnline }` | 更新上線狀態 |

### 伺服器 → 前端

| 事件 | 資料 | 說明 |
|------|------|------|
| `room_state` | `{ room, players, topics, currentRound, currentQuestion, guesses, myPlayerId }` | 加入房間後的完整狀態 |
| `players_updated` | `{ players }` | 玩家列表有變動 |
| `game_started` | `{ room, currentRound }` | 遊戲開始 |
| `round_updated` | `{ currentRound, currentQuestion? }` | 回合狀態變更（subject_answer 遮蔽） |
| `guess_progress` | `{ submitted, total }` | 猜測進度更新 |
| `round_revealed` | `{ currentRound, guesses, players }` | 揭曉結果（含答案）|
| `game_finished` | `{ room, players }` | 遊戲結束 |
| `game_restarted` | `{ room, players }` | 重新開始 |
| `answer_accepted` | `{ answer }` | 告知被猜者答案已收到 |
| `you_were_kicked` | — | 告知被踢玩家 |
| `error` | `{ message }` | 錯誤訊息 |
