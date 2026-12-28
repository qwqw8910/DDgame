# 《辦公室謀殺案》後續優化交接

> 給接手繼續優化劇本殺的人或 AI。做完一項就更新本文件（移到「已完成」、補上 PR 編號）。
> 最後更新：2026-12-28。

## 專案位置

- Repo：DDgame（前端 Vue 3 + Vite 在 `vue-app/`，後端 Node + Socket.io 在 `server/`）
- 劇本殺後端：`server/script-murder/`（`engine/` 狀態機、`view.js` 每人視圖裁切、`scripts/office-murder/` 劇本全文）
- 劇本殺前端：`vue-app/src/apps/script-murder/`
- 找檔案先看 [code-map.md](code-map.md)（元件已依功能分資料夾，下表只寫檔名）
- 先讀：[../script-murder-spec.md](../script-murder-spec.md)（實作規格）、[README.md](README.md)（設計）、[office-murder-portrait-prompts.md](office-murder-portrait-prompts.md)（出圖畫風與禁止清單）
- `office-murder*.md` 含真相與線索全文

## 已完成（不要重做）

| 項目 | 位置 | PR |
|---|---|---|
| 手機底部固定操作列（倒數＋主要按鈕＋房主「⋯」選單） | `SmStageBar.vue` | #152 |
| 分頁提醒（要動手紅點、新線索張數、新必說小點） | `composables/useSmTabBadges.js` | #152 |
| 發言聚光燈與提詞卡 | `SmStory.vue` | #152 |
| 物證文件版型（線索的 `kind`／`head`／`rows`／`hand`） | `SmEvidenceBody.vue` | #152 |
| 真相分段演出（開票 → 兇手 → 真相 → 時間線重演 → 結算），電腦版寬螢幕排版 | `SmReveal.vue`、`SmRevealTimeline.vue`、`SmSuspicionChart.vue` | #152 |
| 6 張角色立繪＋立繪元件（`roles[].portrait`、`victim.portrait`） | `SmPortrait.vue` | #153 |
| A1 真相插畫 2 張（`truth.images`，揭曉後才送到前端） | `SmReveal.vue` | #154 |
| A2 每一幕主視覺 4 張（`acts[].image`，只送目前這一幕的 `actImage`） | `SmActCurtain.vue`、`SmStory.vue` | #154 |
| B1 搜證地圖（剩餘卡數、可深入標記、底部面板、搜證點圓點、查完提示） | `SmSearch.vue`、`SmSearchCards.vue`、`SmPoints.vue`、`data/search.js` | #154 |
| 證詞版型（線索 D2）已截圖確認 | `SmEvidenceBody.vue` | — |
| B2 推理板（勾選表、釘線索、每人一句話，只存在本機） | `SmBoard.vue`、`SmNotebook.vue`、`SmNotes.vue`、`SmPinMenu.vue`、`composables/useSmBoard.js` | 分支 `feat/script-murder-deduction-board` |
| 手冊校對：新增「你的秘密」「你的能力」「你要挖的」三段（`book.secret`／`ability`／`dig`），修正標籤矛盾與劇透 | `roles/*.json`、`data/bookHints.js`、`SmBook.vue` | #170 |
| 開場順序：序章 → 序幕旁白 → 手冊 → 自我介紹（`script.opening`） | `SmPrologue.vue`、`data/narration.js`、`engine/brief.js` | #171 |
| 房主可以當主持人：不參加遊戲、看得到全部、帶流程（2026-12-24 使用者決定主持人看得到全部） | `gmPanel.js`、`components/gm/`、`SmGmSetting.vue` | #173 |
| 結局短片「重演」：7 個鏡頭約 69 秒，用現有立繪、平面圖和真相插畫，沒有另外生圖（`truth.film`，揭曉後才送到前端） | `SmFilm*.vue`、`SmRevealFilm.vue`、`useFilmPlayer.js`、`data/film.js` | #174 |
| 結局從六頁改成三頁：開票 → 案發重演 → 真相大白（使用者決定）。兇手等短片最後才揭曉；短片開頭先介紹四個人的秘密，補上 18:20、19:20 兩個鏡頭；最後一頁放大家的秘密，案發過程、投票變化、記憶誤差收起來。拿掉「兇手」「時間線」兩頁和「身分公開」 | `truth.json`（`secrets`、`film`）、`SmReveal.vue`、`SmRevealSummary.vue`、`SmSecrets.vue`、`SmFold.vue`、`SmFilmSecret.vue` | 分支 `feat/script-murder-ending-film` |
| UI 檢查第一批：手機投票卡移到分頁上方、手機頂列收進「更多」、拿掉深淺色按鈕、面板裡看得到倒數、換幕過場蓋過面板、最終指認與「結束投票」要確認、1024px 三欄不再被切掉 | `SmVote.vue`、`SmGameMobile.vue`、`SmHeaderMenu.vue`、`SmHeaderActions.vue`、`SmTimer.vue`、`useSmHostActions.js` | 分支 `feat/script-murder-ui-polish` |
| UI 檢查第二批：自由討論自動切到線索、手機進度卡縮成一行、點「準備好」人數看還在等誰、電腦按鈕列改放中間欄最下面不蓋內容、沒開放的地點寫出第幾幕開放、序章可以用鍵盤（焦點、方向鍵、Esc） | `useSmTabs.js`、`SmStageCard.vue`、`useSmHint.js`、`SmReadyList.vue`、`SmStageBar.vue`、`SmSearch.vue`、`SmPrologue.vue` | 分支 `feat/script-murder-ui-polish` |
| UI 檢查第三批：「你贏了」改綠底打勾、輸了灰底打叉，倒數最後 30 秒變實心色塊，人物表和開票頁的職稱不再被切斷或斷行，超寬螢幕一行最多 40 字、線索卡兩張並排 | `SmOutcome.vue`、`SmTimer.vue`、`SmCast.vue`、`SmRevealVote.vue`、`sm-theme.css`、`ui.js`（`clueGrid`） | 分支 `feat/script-murder-ui-polish` |
| 場景圖（本機 ComfyUI 生成，沒花 Figma 點數）：結局短片 5 個鏡頭換成插畫（原 A5）、10 個搜證地點各一張（`locations[].image`）、自我介紹過場改成偵訊室；短片與時間線 16:50 的「咖啡」改成保溫杯，和手冊、物證 L16 一致。劇本 v2.4：對過四個人每一段時間的去向，補上空檔、修掉說不通的動機與物證，3F 地圖拿掉舊版血跡（見 [office-murder.md](office-murder.md) 第 4.1 節） | `SmLocationScene.vue`、`SmSearch.vue`、`SmFilmScene.vue`、`SmActCurtain.vue`、[office-murder-scene-prompts.md](office-murder-scene-prompts.md) | 分支 `feat/script-murder-scene-art` |
| 劇本 v3：陳志遠改成故意殺人，第四幕四位嫌疑人各收到一頁記憶補頁（線索 `kind: "memory"`，用 `privateTo` 發給本人），襯衫鑑定自動公開，開場不再說破設定。結局維持一種（見 [office-murder.md](office-murder.md) 第 0 節） | `scripts/office-murder/`、`validate.js`、`SmEvidenceBody.vue`、`SmClueCard.vue`、`office-murder.test.js` | 分支 `feat/script-murder-office-v3` |
| 劇本 v3.1：審稿修正（提早破案、關鍵證據會被兇手藏起來、其他三人缺少排除依據、補頁和手冊衝突、多處時間地點物證矛盾），3 張圖的粉筆輪廓轉向；「你要挖的」和王建德的「建議」不寫嫌疑人的名字，並和可以潑的髒水（`book.smear`）合成一段，前三幕投票前每人要說出最懷疑誰；劇本文字可用 `==…==` 標重要訊息（見 [office-murder.md](office-murder.md) 第 0 節、[adding-a-script.md](adding-a-script.md)） | `scripts/office-murder/`、`SmText.vue`、`SmBook.vue`、`office-murder.test.js`、`map-3f.webp`、`loc-body.webp`、`act-1.webp` | 分支 `feat/script-murder-office-v3` |
| 線索卡並排時同一排一樣高、按鈕貼齊底部；「已經有人深入調查過了」等提示移到「釘到推理板」右邊同一行 | `SmClueCard.vue`、`ui.js`（`clueGrid`） | 分支 `feat/script-murder-office-v3` |
| 階段投票更明顯：開始時播過場、響提示音加震動，投票卡紅框＋「你還沒投」，頂列標題改成「現在投票：你最懷疑誰？」，手機底部多一顆「去投票」 | `SmVote.vue`、`SmActCurtain.vue`、`useStageBar.js`、`useSmRoomSound.js`、`view.js`（`isVoting`／`mustVote`） | 分支 `feat/script-murder-office-v3` |
| 自由討論開始時播過場，按鈕改成「討論完了」；最終指認前那次改叫「最後討論」：有過場、標題與提示，按鈕改成「可以指認了」，房主跳過要先確認（原本和搜證的按鈕一樣，連按兩下就跳過） | `view.js`（`isLastDiscuss`）、`useStageBar.js`、`SmActCurtain.vue`、`useSmHostActions.js` | 分支 `feat/script-murder-office-v3` |
| 劇本 v3.2：第二幕的線索太集中指向陳志遠，改成襯衫、借閱紀錄、林雅雯第四幕必說都不寫他的名字，偵探私密證詞 D2 延到第三幕（見 [office-murder.md](office-murder.md) 第 0 節） | `scripts/office-murder/`、`office-murder.test.js` | 分支 `feat/script-murder-act4-memory` |
| 第四幕的記憶獨立顯示：「劇情」最上面多一塊「你想起了一些事」（剛換幕時攤開，開始公布道具後收成一行），「線索」裡也和搜到的線索分開；卡片上「可以不說，也可以說謊」移到最前面並改紅字 | `SmMemory.vue`、`SmClues.vue`、`SmEvidenceBody.vue`、`data/view.js`（`isMyMemory`） | 分支 `feat/script-murder-act4-memory` |
| 劇本 v3.3：新增 8 張秘密線索 L21～L28（四位嫌疑人各 2 張），多開放 1F 大廳、1F 員工餐廳、王建德的車；手冊補上對應的內容（見 [office-murder.md](office-murder.md) 第 5.1 節） | `scripts/office-murder/`、`office-murder.test.js` | 分支 `feat/script-murder-secret-clues` |
| 劇本 v3.4：會議中間暫停 15 分鐘，張浩然到第四幕仍有嫌疑，搜到 L29 報價核對表才能排除他（見 [office-murder.md](office-murder.md) 第 0 節） | `clues.json`、`roles/C.json`、`office-murder.test.js` | 分支 `feat/script-murder-secret-clues` |
| 劇本 v4：真兇從陳志遠改成林雅雯，反轉放在「19:10 他已經死了」只有她說過；新增照片鑑定 F6，D2 換成報案筆錄，陳志遠的不在場證明只靠自己的必說、不加證人（和 v3.4 的差異、下次怎麼調見 [office-murder-v4-changes.md](office-murder-v4-changes.md)） | `scripts/office-murder/`、`office-murder.test.js` | 分支 `feat/script-murder-secret-clues` |
| 劇本 v4.1：L19 公開「邊緣乾了一圈」，讓陳志遠不靠 L18 也能洗白；L16 保溫杯延到第四幕；隨身包三張卡的標題不寫內容；還沒開放的地點不送名稱和圖；第一幕起偵探第一個發言（原因與還沒決定的建議見 [office-murder-v4-changes.md](office-murder-v4-changes.md) 第 8 節） | `scripts/office-murder/`、`view.js`（`buildScript`）、`engine/brief.js`、`SmSearch.vue`、`office-murder.test.js`、`view.test.js`、`engine.test.js` | 分支 `feat/script-murder-deduction-clues` |
| 劇本 v4.2：證據不直接指名林雅雯。合照改丟在茶水間的垃圾桶，保溫杯混在茶水間的吊櫃，照片鑑定不寫是從嫌疑人身上找到（見 [office-murder-v4-changes.md](office-murder-v4-changes.md) 第 9 節） | `clues.json`、`acts.json`、`truth.json`、`roles/B.json`、`office-murder.test.js` | 分支 `feat/script-murder-deduction-clues` |
| 劇本 v4.3：每個人一開始就確定知道另一個人的秘密（四人一圈），但沒有證據，說出來也有代價；「你要挖的」跟著改。藥袋 L24 和隨身包提前到第二幕、稽核室便條 L20 提前到第三幕，四個秘密分散在前三幕證明；序幕公布員工誠信條款 P0，寫明禁止婚外情和賄賂（見 [office-murder-v4-changes.md](office-murder-v4-changes.md) 第 10 節） | `roles/A.json`～`D.json`、`clues.json`、`acts.json`、`script.json`、`SmEvidenceBody.vue`、`office-murder.test.js`、`view.test.js` | 分支 `feat/script-murder-known-secrets` |
| 劇本 v4.4：偵探主持問話。偵探改成警方派來的刑警，每一幕（含序幕）第一個開場並說出這一幕的題目；序幕拿掉討論；「自由討論」改叫「偵探問話」；台詞和只給他看的提醒分開（`book.cues`）；規則加上「還沒問到的可以之後再說」；主持人多一句提示（見 [office-murder-v4-changes.md](office-murder-v4-changes.md) 第 11 節） | `roles/DET.json`、`acts.json`、`script.json`、`engine/brief.js`、`engine/flow.js`、`viewParts.js`、`validate.js`、`SmCues.vue`、`useStageBar.js`、`data/view.js` | 分支 `feat/script-murder-detective-host` |

## 必守規則

1. **不能爆雷**：這本是 `hiddenKiller`，兇手到第四幕收到記憶補頁才知道自己是兇手。開場、幕名、偵探手冊不能說「不致命」「都動過手」（`office-murder.test.js` 會檢查）。四位嫌疑人在任何 UI 和圖裡都要一樣可疑。圖片和 UI 不能多出劇本文字裡沒有的線索。物證只能有一個版本（內容以 JSON 為準）。證據只是輔助，不能寫東西在兇手身上找到（2026-12-28 使用者決定）。
2. 隱藏資訊只能經過 `server/script-murder/view.js` 裁切後送到前端。主持人的全部內容（`view.gm`）也只能從這裡給，條件是「看的人就是 `game.gmId`」。
3. 字體分工：故事內容用襯線字（`font-display`、`.sm-story`），系統提示與按鈕用無襯線字。
4. 圖片裡不放任何文字；中文由程式疊上去。
5. **先用本機 ComfyUI 生圖**（不花點數，做法見 [office-murder-scene-prompts.md](office-murder-scene-prompts.md)），本機做不到再用 Figma。**Figma AI 點數很有限**（Starter 方案）：
   - 生圖前先列出要生什麼、要用幾次，經使用者同意才生。
   - 盡量一次生成合照或多格分鏡，再裁成多張。
   - 先用 `gemini-3.1-flash-lite-image` 試稿，確定再用 `gpt-image-2.5-flare`。
   - 畫風沿用 [office-murder-portrait-prompts.md](office-murder-portrait-prompts.md) 第 1 節的共用前綴。
   - Figma 檔：https://www.figma.com/design/YzeTNPUEK6tKdQb6tzEwG2
   - 生成的原圖存到 `docs/assets/script-murder/office-murder/`，裁好的圖轉成 WebP 放 `vue-app/public/script-murder/office-murder/`。
6. Git：送出時用 repo 的 `/pr-commit-push` skill。新功能從最新的 `origin/main` 開新分支，不在已合併的分支上疊 commit。
7. 驗證：
   - 後端：`cd server && npm run test:unit`，以及 `node --test --test-force-exit tests/integration/script-murder.test.js`
   - 前端：`cd vue-app && npx vite build`
   - 實際在瀏覽器玩：開發環境大廳有「單人試玩（電腦補滿）」。手機 390px 和電腦 1440px 都要看。
   - 不要動使用者自己開的 dev server，另開 port。例如後端用 `PORT=5599 CORS_ORIGIN=http://localhost:5181 node server.js`，前端用 `VITE_SOCKET_URL=http://localhost:5599 npx vite --port 5181`。
8. 遊戲進度會存檔，伺服器重啟後接回同一局（`index.js` 的 `snapshot`）。`game` 裡只放能轉成 JSON 的資料，不要用 `Map`／`Set`。改了狀態格式、舊存檔會讀錯時，把 `snapshot.version` 加 1；進行中的房間會回到大廳。

## 優化方向（建議順序）

### A. 需要出圖（會花點數，每項先經使用者同意）

- **A3（選做）重生合照二**：讓王建德站在中間。他目前在合照最左邊，裁切後頭看起來比其他人稍大。
- **A4（謹慎）公開物證照片**：例如 P2 碎掉的石頭擺件。圖必須和文字完全一致，否則不做。

- **A7（選做）新地點的場景圖**：1F 大廳、1F 員工餐廳、王建德的車還沒有圖（畫面會直接不顯示圖）。
- **A6（選做）最終指認的過場圖**：目前用封面墊底。試過「四份一樣的檔案夾」，模型只畫出兩份，像在暗示嫌疑人剩兩個，沒有採用。
- ~~**A8 兇手圖重畫**~~：不用畫了。結局改版後拿掉「兇手」那一頁，`finale-1.webp` 沒有地方會用到（檔案還留著）。

### B. 不需要出圖

- ~~**B3 討論引導**~~：**不做**（2026-12-24 使用者決定）。做出來看過，在討論步驟列出關鍵問題會讓推理太容易。之後也不要加類似的提示。v4.4 偵探每一幕的題目只有他自己（和主持人）看得到，由他口頭問，不要顯示給其他人。
- **B4 最終指認多題作答**：除了兇手，再答兇器、動機、關鍵時間，揭曉時計分。要改 `engine/vote.js` 和 `view.js`，要補測試。
- **B5 出示證據**：會改變玩法（目前規格刻意不讓玩家公開線索），**動工前先問使用者要不要做、規則怎麼定**。

- **B6 UI 檢查剩下的項目**（2026-12-25 用 game-ui-ux 檢查，劇本殺三批 17 項都修完了，剩別的遊戲）：
  - 月夜村莊、山中別館也固定用自己的主題，頂列卻還有深淺色按鈕，還沒確認配色會不會壞。要拿掉就傳 `:show-theme="false"` 給 `RoomHeader`／`RoomEntry`。

### C. 已知尚未驗證

- 真人玩過一次（2026-12-27，v3.3 之前的版本）；v3.4 之後（v4～v4.4）都還沒有真人試玩。
- 搜證點數比線索多：全桌每幕 11 點，各幕新開放的卡（含深入調查）從 6、6、7、2 張加到 7、9、9、5 張（v4.3），還是比點數少，第四幕最明顯。已提過、還沒決定要不要做：嫌疑人第一、四幕改成 1 點，加 3 張誤導線索，偵探每幕可以花 1 點「覆查」一張別人拿走的線索。

## 工作方式

每一項先讀相關檔案，提出計畫並等使用者確認後再做。做完要回報改了什麼、怎麼驗證的；沒做到或沒驗證的地方照實說，並更新本文件。
