# 前後端共用協定（`server/protocol/`）

前端與後端共用的常數放這裡，兩邊都從同一份 JSON 讀取，避免手動同步。

| 檔案 | 內容 | 後端讀取 | 前端讀取 |
|------|------|----------|----------|
| `room.json` | 房間模組的 Socket 事件名稱（`events`）與錯誤碼（`errors`） | `server/room/events.js` | `vue-app/src/shared/composables/useRoom.js`（`@protocol/room.json`） |
| `same-word.json` | 同詞相遇的人數、詞與段落規則、稱號門檻、計分常數、預設設定 | `server/same-word/logic/core.js` | `vue-app/src/apps/same-word/data/constants.js`（`@protocol/same-word.json`） |
| `mountain-lodge.json` | 山中別館的人數、各 Level 角色與人數範圍、能力發動階段、各階段秒數（閱牌／開票／投票／離線代傳）、暱稱長度 | `server/mountain-lodge/gameLogic.js` | `vue-app/src/apps/mountain-lodge/data/constants.js`（`@protocol/mountain-lodge.json`） |
| `gem-td.json` | 甜點守衛戰的人數上下限、每回合甜點數、波數／建造秒數／難度 id／倍速選項、合作迷宮人數、暱稱長度 | `server/gem-td/config.js`、`server/gem-td/leaderboard.js` | `vue-app/src/apps/gem-td/data/gems.js`（`@protocol/gem-td.json`） |
| `script-murder.json` | 劇本殺的 appId、房間人數上限、步驟名稱與中文標籤、階段投票／最終投票／延長秒數 | `server/script-murder/engine.js`、`index.js` | `vue-app/src/apps/script-murder/data/constants.js`（`@protocol/script-murder.json`） |
| `gravity-run.json` | 重力跑者的 simVersion、tick 率、定點物理常數（重力、速度階、翻轉冷卻、判定框）、難度曲線、各模式追擊線距離、同機人數／賽制／觸控區、主迴圈追趕與倒回上限、角色與顏色清單、localStorage key | （M2 起）`server/gravity-run/` | `vue-app/src/apps/gravity-run/data/constants.js`（`@protocol/gravity-run.json`），再傳給模擬核心 `server/gravity-run/sim` |
| `gravity-run-chunks.json` | 重力跑者的關卡區塊模板（15×24 字元圖、tier、可否鏡像）；新增模板須通過 `tests/unit/gravity-run/solvability.test.js` | （M2 起）同上 | 同上 |

## 為什麼放在 `server/` 底下

Render 的 Root Directory 設為 `server`，部署時只看得到這個資料夾；
前端在 GitHub Actions 建置時會 checkout 整個 repo，所以由前端用 Vite alias `@protocol` 跨資料夾讀取。

## 規則

- 只放 **純資料**（JSON），不放程式碼：後端是 CommonJS、前端是 ESM，JSON 兩邊都能直接 import。
- 改名或刪除事件時，前後端會同時生效；新增事件後記得兩邊都實作。
