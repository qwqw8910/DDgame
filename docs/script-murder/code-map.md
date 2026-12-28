# 劇本殺 — 檔案地圖

要改東西時先看這裡，直接開對應的檔案。加檔案、搬檔案時一起更新本頁。

路徑簡寫：**後端** `server/script-murder/`、**前端** `vue-app/src/apps/script-murder/`、**共用** `vue-app/src/shared/`。

## 我想改……

| 想改的東西 | 檔案 |
|---|---|
| 劇本內容 | 後端 `scripts/<劇本 id>/`（新增一本見 [adding-a-script.md](adding-a-script.md)） |
| 劇本可以有哪些欄位、格式檢查 | 後端 `scripts/validate.js`、`scripts/load.js` |
| 哪些劇本資料所有人都看得到 | 後端 `scripts/publicScript.js` |
| 每個人各自看得到什麼（防爆雷） | 後端 `view.js`（唯一出口）；還沒開放的地點名稱在 `buildScript` 擋掉 |
| 主持人看得到什麼 | 後端 `gmPanel.js`（只由 `view.js` 放進主持人的視圖）；線索卡、手冊要送哪些欄位在 `viewParts.js` |
| 主持人的畫面 | 前端 `components/gm/`；大廳開關在 `components/room/SmGmSetting.vue` |
| 步驟順序、換幕、計時、準備 | 後端 `engine/flow.js`；劇情與必說的項目、發言順序在 `engine/brief.js` |
| 搜證地點的場景圖 | 圖檔名在劇本 `script.json` 的 `locations[].image`；畫面在前端 `components/clues/SmLocationScene.vue` |
| 搜證規則、點數 | 後端 `engine/search.js`；每幕點數上限在 `engine/state.js` |
| 投票、勝負判定 | 後端 `engine/vote.js` |
| 選劇本、分配角色、設定主持人 | 後端 `engine/lobby.js` |
| Socket 事件、自動推進、重啟後接回 | 後端 `index.js` |
| 電腦玩家 | 後端 `bots.js` |
| 前後端共用常數（秒數、步驟名稱、環境音種類） | `server/protocol/script-murder.json` |
| 送出的動作 | 前端 `composables/useScriptMurder.js` |
| 步驟提示文字、有哪些按鈕 | 前端 `composables/useStageBar.js`（畫面：電腦頂列與按鈕列、手機底部列 `components/room/SmStageBar.vue`；手機上方進度卡 `SmStageCard.vue`，什麼時候攤開在 `useSmHint.js`；「還在等誰」名單 `SmReadyList.vue`） |
| 頂列有哪些按鈕 | 前端 `components/room/SmHeaderActions.vue`；手機（小於 640px）收進 `SmHeaderMenu.vue` |
| 投票卡（階段投票點了就送出、最終指認要再確認） | 前端 `components/story/SmVote.vue`；手機放在分頁上方（`SmGameMobile.vue`），電腦在中間欄；還沒投時的紅框與「去投票」看 `data/view.js` 的 `mustVote` |
| 房主操作要不要先確認 | 前端 `composables/useSmHostActions.js` |
| 換步驟時自動切到哪個分頁 | 前端 `composables/useSmTabs.js`；紅點與數字在 `useSmTabBadges.js` |
| 什麼時候出聲 | 前端 `composables/useSmRoomSound.js`；音色在 `data/sounds.js` |
| 從視圖取角色、嫌疑人、輪到誰 | 前端 `data/view.js`（不要在元件裡重寫） |
| 開場順序（序章 → 序幕 → 手冊） | 前端 `components/room/SmPrologue.vue`；旁白怎麼分段、排清單在 `data/narration.js` |
| 結局短片的分鏡與字幕 | 後端 `scripts/<劇本 id>/truth.json` 的 `film`（欄位見規格第 3 節） |
| 結局的「大家的秘密」「案發過程」 | 後端 `scripts/<劇本 id>/truth.json` 的 `secrets`、`timeline`；前端 `components/reveal/SmSecrets.vue`、`SmRevealSummary.vue` |
| 結局短片的畫面、節奏、聲音 | 前端 `components/reveal/SmFilm*.vue`；播放控制 `composables/useFilmPlayer.js`；字幕停留秒數 `data/film.js` |
| 角色顏色、文字裡的人名辨識 | 前端 `data/roleColors.js` |
| 手冊每段「能不能說」 | 前端 `data/bookHints.js` |
| 偵探每一幕的台詞、只給他看的提醒 | 後端 `scripts/<劇本 id>/roles/` 偵探那一檔的 `mustSay`、`cues`；提醒的畫面在前端 `components/story/SmCues.vue` |
| 討論步驟的名稱（偵探問話／最後問話／自由討論） | 前端 `data/view.js` 的 `discussLabel`；偵探、玩家、主持人各自的提示在 `composables/useStageBar.js` |
| 配色、房間底圖 | 前端 `styles/sm-theme.css`；物證紙張與版型在 `styles/sm-evidence.css` |

## 前端元件

`pages/ScriptMurderRoomPage.vue` 只負責組裝，畫面都在 `components/`：

| 資料夾 | 內容 |
|---|---|
| `room/` | 房間外框：大廳、選劇本、進度列、電腦三欄／手機分頁、規則、序章、換幕過場、聲音 |
| `story/` | 劇情分頁（聚光燈、想起來的事 `SmMemory.vue`、只給自己看的提醒 `SmCues.vue`、旁白、風向紀錄、人物表）、手冊、投票 |
| `clues/` | 搜證地圖、線索清單、線索卡、物證版型 |
| `board/` | 我的推理：推理板、筆記、釘選 |
| `gm/` | 主持人畫面：電腦三欄／手機分頁、角色與手冊、全部線索、真相 |
| `reveal/` | 結局三段：開票、案發重演（結局短片；沒做短片改放真相旁白）、真相大白（勝負、大家的秘密，其他收在 `SmFold.vue`） |
| `common/` | 到處都會用的 `SmText`（人名上色）、`SmPortrait`（立繪）、`SmTimer`（倒數，剩不到 30 秒變實心色塊） |

## 其他遊戲也能用的

| 檔案（`shared/composables/`） | 用途 |
|---|---|
| `useRoomEntry.js` | 從網址進房、補暱稱、改名（劇本殺只在等待室）、toast、邀請朋友、離開 |
| `useSwitchGame.js` | 換個遊戲：房主帶全房搬到另一款（`useRoomEntry` 已接上，結算畫面放 `SwitchGameButton`） |
| `createSoundscape.js` | 合成音效＋環境音，兩個頻道各自開關與音量 |
| `createForcedTheme.js` | App 固定用自己的主題，離開時還原 |
| `useMediaQuery.js`、`useNow.js` | 畫面寬度條件、倒數用的時鐘 |

## 寫法約定

- 一個檔案一個職責，盡量在 200 行以內；超過就先想能不能拆。
- 引擎分檔的相依方向：`state` ← `lobby`／`brief`／`search`／`vote` ← `flow`，不要反過來。外面一律 `require('./engine')`。
- 圖層（z-index）：底部操作列 30、頂列 40、底部面板與選單 50、釘選選單 60、換幕過場 70。新的浮層照這個順序排。
- 全站樣式把 `span` 設成 16px，不會跟著外層的 `text-sm` 變小；要小字就直接寫在 `span` 上。
- 超寬螢幕一行最多 40 個字：故事內文寫在 `sm-theme.css` 的 `.sm-story`，其他長段落自己加 `max-w-[40em]`；線索卡清單用 `ui.js` 的 `clueGrid`，夠寬就兩張並排。
- 主色是血紅，留給兇手、主要按鈕和快沒時間；「你贏了」這類好消息用 `success`（`reveal/SmOutcome.vue`）。
- 程式裡不寫死某一本劇本的內容（日期、地點、角色名、票數），一律從劇本資料來。
