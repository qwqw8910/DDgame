# 甜甜的小秘密

多人互動工具平台，收錄多款小遊戲與生活工具，和朋友一起玩。

## 專案結構

```
vue-app/   ← Vue 3 + Tailwind 4 前端（GitHub Pages）  → vue-app/README.md
server/    ← Node.js + Socket.io 後端（Render）      → server/README.md
docs/      ← 設計文件、規格與目錄規範                  → docs/STRUCTURE.md
```

新增 App、元件或資料前，請先閱讀 [`docs/STRUCTURE.md`](docs/STRUCTURE.md)。

## 快速啟動

```bash
npm install                       # 根目錄（concurrently）
npm install --prefix server && npm install --prefix vue-app

npm run dev                       # 一鍵同時啟動前後端
npm run dev:server                # 只啟動後端  http://localhost:3000
npm run dev:web                   # 只啟動前端  http://localhost:5173
```

環境變數見 `server/.env.example`、`vue-app/.env.example`。

## 目前工具

| 工具 | 說明 | 狀態 |
|------|------|------|
| 懂我再說 | 多人互動猜測遊戲 | live |
| 今晚吃什麼 | 附近餐廳隨機抽籤 | live |
| 話題產生器 | 隨機抽出聊天話題 | live |
| 默契字囊團：字元風暴 | 多人提示、字元代換、協力猜題 | live |
| 晚餐邀請選擇器 | 惡搞版晚餐邀請，強迫同意 | live |
| 十分男女 | 抽題、評分、互評（1–10 分） | live |
| 故事關係圖 | 拖拉節點的視覺化故事白板 | live |
| 爬樓梯抽籤 | 阿彌陀籤動畫抽籤，私人結果連結與驗證清單 | live |
| 山中別館殺人事件 | 傳牌、說謊、推理 | live |
| 劇本殺 | 多幕推進、搜證、輪流發言；首本《辦公室謀殺案》（5 人本），可加電腦玩家單人試玩 | beta |
| 月夜村莊 | 6～12 人狼人殺（角色依人數自動配置），系統擔任法官；含搗亂者角色、音效與日夜轉場 | beta |
| 甜點守衛戰 | 1～6 人塔防：蓋迷宮、合成甜點、守住蛋糕（致敬寶石 TD）；另有單人、離線可玩的擺盤模式 | live |
| 同詞相遇 | 2–12 人每題同時寫一個詞，同詞人越多分越高，最後有合作終局與默契榜 | live |
| 九宮格失控修復 | 3～8 人接力畫圖：每人只看得到原圖的一小塊，先畫外圍、最後補中間，拼起來對照原圖；另有單機試畫 | beta |
| 點格棋 | 2 人線上對戰，4×4／5×5 盤面，普通與進階（格內有分數）兩種計分 | live |
| 步步為營 | 2～4 人線上對戰，9×9 棋盤走到對面底線，可放擋板拉長對手的路（跳棋、禁止堵死） | beta |
| 分帳 | 房間記帳、多種分攤、簡化債務；不用註冊，同名即同人 | live |
| 重力跑者 | 單人無盡與同機 2～4 人，可離線玩 | beta |
| 圖片壓縮 | WebP／JPEG／PNG 壓縮，全程在瀏覽器處理、不上傳 | beta |

## 各工具技術與文件

多人房間類遊戲共用 `server/room` 房間模組（建房、加入、重連、房主轉移）與 `server/lib/gameNamespace.js` 遊戲框架，各遊戲在 `server/<app>/` 以獨立 Socket.io namespace 註冊（`server.js` 的 `GAMES` 註冊表）；前端在 `vue-app/src/apps/<app>/`，路由與首頁卡片寫在各自的 `manifest.js`，socket 用戶端用 `shared/composables/createGameClient.js`。前後端共用的事件名稱在 `server/protocol/`。

| 工具 | 前端路由 | 後端 | 規格／設計文件 |
|------|----------|------|----------------|
| 懂我再說 | `/game`、`/room` | `server/know-me/`（題庫管理 API：`admin.js`） | [設計文件](docs/design/終極二選一_設計文件.md) |
| 默契字囊團 | `/character-storm` | `server/character-storm/` | [設計文件](docs/design/默契字囊團_設計文件.md)、[UI 修正規格](docs/character-storm-ui-fixes-spec.md)、[詞庫](docs/character-storm-word-list.md)、[詞庫審查](docs/character-storm-word-audit.md) |
| 山中別館殺人事件 | `/mountain-lodge` | `server/mountain-lodge/` | — |
| 劇本殺 | `/script-murder` | `server/script-murder/`（劇本在 `scripts/<劇本>/`，引擎在 `engine/`） | [規格](docs/script-murder-spec.md)、[檔案地圖](docs/script-murder/code-map.md)、[新增劇本](docs/script-murder/adding-a-script.md)、[系統設計](docs/script-murder/README.md)、[辦公室謀殺案](docs/script-murder/office-murder.md) |
| 月夜村莊 | `/werewolf` | `server/werewolf/`（純邏輯在 `gameLogic.js`） | [規格](docs/werewolf-spec.md) |
| 甜點守衛戰 | `/gem-td` | `server/gem-td/`（數值在 `config.js`，含平衡模擬） | [規格](docs/gem-td-spec.md)、[擺盤模式規格](docs/gem-td-plates-spec.md)、[美術計畫](docs/gem-td-art-plan.md) |
| 同詞相遇 | `/same-word` | `server/same-word/` | [規格](docs/same-word-spec.md)、[UI／素材／動畫](docs/same-word-ui-assets-animation.md)、[生圖提示詞](docs/same-word-image-prompts.md) |
| 九宮格失控修復（暫名） | `/nine-grid` | `server/nine-grid/`（照片存 Supabase Storage） | [規格](docs/nine-grid-spec.md) |
| 點格棋 | `/dots-boxes` | `server/dots-boxes/` | [規格](docs/dots-boxes-spec.md) |
| 步步為營 | `/quoridor` | `server/quoridor/`（純邏輯在 `gameLogic.js`） | [規格](docs/quoridor-spec.md) |
| 分帳 | `/split-bill` | `server/split-bill/`（Supabase 持久化） | [規格](docs/ideas/split-bill-spec.md) |
| 爬樓梯抽籤 | `/ladder` | 純前端 | — |
| 重力跑者 | `/gravity-run` | 純前端（模擬核心在 `server/gravity-run/sim/`） | [規格](docs/gravity-run-spec.md) |
| 圖片壓縮 | `/webp-compress` | 純前端 | — |
| 今晚吃什麼 | `/dinner-picker` | 純前端 | [構想](docs/ideas/dinner-picker.md) |
| 晚餐邀請選擇器 | `/dinner-invite` | 純前端 | [設計文件](docs/design/晚餐邀請選擇器_設計文件.md) |

其他文件：[房間系統統一規範](docs/design/房間系統_統一規範.md)、[房間模組規格](docs/design/房間模組_規格文件.md)、[PWA 構想](docs/ideas/pwa-support.md)、[女巫獵人規格草案（尚未實作）](docs/witch-hunter-spec.md)、[暗號臥底設計文件（草案）](docs/design/暗號臥底_設計文件.md)。

## 近期更新

- 玩完可以直接換下一款：房主按「換個遊戲」，全房一起搬到新房間，不用重新發連結；最初的邀請連結也會帶晚到的朋友過去。
- 邀請連結貼到 LINE、Discord 會顯示遊戲名稱與封面；邀請視窗加上 QR Code 與手機分享；伺服器休眠時會說明正在叫醒。
- 「甜點守衛戰」新增擺盤模式：三盤挑一盤拖到桌上，蓋迷宮、合成變身，單人、離線可玩，三種桌子大小。
- 新增「劇本殺」（beta）：多幕推進、搜證、輪流發言，首本《辦公室謀殺案》；開發環境可用電腦玩家補位單人試玩。
- 新增「月夜村莊」（狼人殺）：6／9／12 人板子，系統擔任法官；9／12 人局加入「搗亂者」（發牌時指定一人必須說的台詞）；Web Audio 合成音效與環境音、日夜眼皮轉場、角色牌與背景素材。
- 新增「步步為營」（Quoridor，2～4 人線上對戰，beta）：9×9 棋盤、跳棋、擋板與堵路驗證，Web Audio 合成音效；房主可選 2 人或 4 人局：4 人從四邊出發、每人 5 片擋板、順時針輪流，中途投降或離開的人棋子退場、擋板保留，剩最後一人獲勝。
- 新增「點格棋」（2 人線上對戰，含進階計分與合成音效）。
- 新增「甜點守衛戰」、「同詞相遇」、「分帳」、「爬樓梯抽籤」。
- 新增 PWA 支援（可安裝、更新提示）。
- 新增「血染鐘樓」與「山中別館殺人事件」。
- 前端全面改用 Tailwind CSS 4 + Reka UI，`vue-app/src/` 依 `docs/STRUCTURE.md` 重構為 `apps/`；題庫管理後台遷入 Vue（`/admin`）。
- 字元風暴房間頁 UX 強化、角色辨識與提示提交流程修正、新增音效管理。
