# 同詞相遇（`same-word`）優化改造計畫書

> 狀態：A–D 全部實作完成（§5 已標 ✅），決策定案（§6），實作規格見 §9 | 日期：2026-12-08
> 基準：`feat/same-word-ux` @ `7ac8a46`；規格 `docs/same-word-spec.md` v4
> 範圍：前端 `vue-app/src/apps/same-word/`、伺服器 `server/same-word/`、共用常數 `server/protocol/same-word.json`。共用房間模組（`server/room`、`shared/components/room`）只列影響，不在本計畫內修改。

---

## 0. 摘要

整體架構乾淨（純函式邏輯、每人專屬視圖、資訊隱藏做得好），測試覆蓋主要流程。審視後的問題集中在四類：

| 類別 | 數量 | 最重要的一項 |
|---|---|---|
| 已確認的缺陷 | 6 | 接句中非輪到的人離開，輪到的人會被無聲換掉（已用腳本重現） |
| 體驗痛點 | 15 | 斷線玩家拖住「全員送出就揭曉」，而且畫面上看不出是誰 |
| 設計一致性 | 8 | 接句元件用 v2 設計系統，題目／接龍／結算還是舊樣式，同一個遊戲兩種視覺語言 |
| 邊界狀況 | 12 | 第 1 題就提前結算，結算頁把所有人標成「💔 死對頭」 |

建議分四個階段做：**A 修缺陷 → B 視覺統一 → C 體驗強化 → D 需決策的規則調整**。A、B 不改規則，可以直接做；D 需要先確認（見 §6）。

優先級：**P0** 會讓玩家卡住或看到錯誤結果；**P1** 明顯影響體驗或一致性；**P2** 打磨。工作量：S（< 半天）、M（約 1 天）、L（2 天以上）。

---

## 1. 已確認的缺陷

### BUG-1（P0）接句：非輪到的人離開，輪到的人被無聲換掉

- **位置**：[relay.js:52-57](../server/same-word/logic/relay.js#L52-L57) `relayWriter`、[relay.js:113-122](../server/same-word/logic/relay.js#L113-L122) `leaveRelay`
- **原因**：輪到誰是用「已完成段數 % 剩餘人數」從過濾後的順序算出來的。任何人離開，取模的對應就會位移。
- **重現**（4 人、順序 A B C D、已接 2 段，C 正在寫）：A 離開 → 輪到的人變成 D，`writerChanged: false`，倒數沒有重設。
- **影響**：C 打到一半的字送出時被拒（「還沒輪到你」）；D 突然輪到，只剩半段時間；可能同一人連續接兩棒。另外「輪到的人離開」時，接手者也不一定是順序上的下一位。
- **做法**：`relay` 狀態改存一個游標 `cursor`（目前輪到 `order` 中的第幾位），每接完一段（含卡住）往後找下一位在場玩家；離開時只有離開者正是輪到的人才前進游標並重新計時。前端 [SwRelayTurn.vue:112-119](../vue-app/src/apps/same-word/components/SwRelayTurn.vue#L112-L119) `turnsUntilMe` 改用伺服器下發的游標計算，不自己重算。
- **測試**：單元測試補「前面的人離開」「後面的人離開」「輪到的人離開」三種情況，斷言輪到的人與 `turnEndsAt`。
- **工作量**：M

### BUG-2（P0）揭曉計分出錯時，房間永遠卡在書寫階段

- **位置**：[index.js:61-72](../server/same-word/index.js#L61-L72) `settle`
- **原因**：`settleRound` 丟例外時只記 log 就 return，計時器已清掉、狀態沒推送，沒有任何東西會再推進遊戲。`scheduleTurn` 的 `timeoutTurn` 失敗也一樣。
- **做法**：失敗時改走 `backToLobby(roomId, game, '遊戲發生錯誤，回到大廳。')`，至少讓房間可以重新開始。
- **工作量**：S

### BUG-3（P1）大廳頁玩法說明仍是 v3 規則

- **位置**：[SameWordLobbyPage.vue:21-26](../vue-app/src/apps/same-word/pages/SameWordLobbyPage.vue#L21-L26)
- **內容**：寫著「越早和別人寫出同一個詞，默契越高」「最後只剩一人沒配對，就是『與眾不同』」，v4 已經沒有這些規則；也沒有提到題目模式、接龍模式。
- **做法**：依三種模式重寫 4 條規則（題目輪計分、終局合作、接龍、接句各一句）。
- **工作量**：S

### BUG-4（P1）全形英文前端擋、伺服器收

- **位置**：[constants.js:52-58](../vue-app/src/apps/same-word/data/constants.js#L52-L58) `checkWord`
- **原因**：伺服器 `normalizeWord` 會先把全形英文轉半形再驗證，前端 `checkWord` 沒轉，輸入「ＡＰＰＬＥ」會被前端擋下並提示「請輸入中文或英文」。
- **做法**：把正規化邏輯放進 `protocol`（或前端複製同一個轉換），前後端用同一套。
- **工作量**：S

### BUG-5（P1）接龍：上一輪全員空白時沒有線索

- **位置**：[SwPrompt.vue:56-65](../vue-app/src/apps/same-word/components/SwPrompt.vue#L56-L65)、伺服器 `beginRound`
- **原因**：接龍第 2 輪起的線索只取上一輪的詞。上一輪如果大家都沒送出（例如全員斷線或都放空），畫面只剩說明文字，沒有任何可接的詞。終局挑戰同理。
- **做法**：線索往回找最近一輪有詞的；都沒有就退回顯示起始題目。畫面加一行「上一輪沒有人寫，沿用第 N 輪的詞」。
- **工作量**：S

### BUG-6（P2）接句投票：已離場者的票仍計入

- **位置**：[result.js:103-105](../server/same-word/logic/result.js#L103-L105)
- **原因**：結算加總 `r.votes` 全部的票，沒有排除 `leftIds`。獎項只頒給在場者，但票數仍受離場者影響。
- **做法**：依 §6 的決策處理（建議保留票數，因為投票是當下的真實反應，但在規格寫清楚）。
- **工作量**：S

---

## 2. 體驗痛點

### 2.1 書寫階段

| ID | 優先 | 問題 | 位置 | 建議 |
|---|---|---|---|---|
| UX-1 | P0 | 斷線玩家拖住「全員送出就揭曉」，大家只能等滿 30 秒，而且畫面看不出在等誰。伺服器已在視圖下發 `online`，前端完全沒用 | [index.js:41](../server/same-word/index.js#L41)、[SwPromptPhase.vue:12-17](../vue-app/src/apps/same-word/components/SwPromptPhase.vue#L12-L17) | 送出狀態徽章加「📴 斷線」狀態；進度文字改「已送出 3 / 4（1 人斷線）」。規則面見 §6 D-1 |
| UX-2 | P1 | 接龍「用過的詞」要送出後才被伺服器擋，錯誤用底部 toast 顯示，視線要離開輸入框 | [SwWriteBox.vue:73-82](../vue-app/src/apps/same-word/components/SwWriteBox.vue#L73-L82) | 前端送出前比對 `usedWords`，直接顯示在輸入框下方的提示行；伺服器錯誤碼 `WORD_USED`、`BAD_WORD`、`TIME_UP` 也改導到同一行 |
| UX-3 | P1 | 輪次標籤重複三次：頂列「第 2 / 5 題」、題目卡「第 2 / 5 題 · …」、揭曉卡「第 2 / 5 題」 | `headerProgress`、[SwPrompt.vue:5](../vue-app/src/apps/same-word/components/SwPrompt.vue#L5)、[SwPromptPhase.vue:37](../vue-app/src/apps/same-word/components/SwPromptPhase.vue#L37) | 頂列保留進度；卡片內只放玩法提示，不再重複題號 |
| UX-4 | P2 | 已經送出的人仍會聽到最後 3 秒滴答聲 | [SwWriteBox.vue:54](../vue-app/src/apps/same-word/components/SwWriteBox.vue#L54) | 已送出且輸入框內容未改時不響 |
| UX-5 | P2 | 題目卡上的提示文字很長（「第 x / y 題 · 寫下第一個想到的詞，越多人跟你一樣越高分」），手機上會折成兩三行，擠壓題目 | [SwPrompt.vue:5](../vue-app/src/apps/same-word/components/SwPrompt.vue#L5) | 題目為主角；玩法提示只在第 1 題顯示，之後收起 |

### 2.2 揭曉階段

| ID | 優先 | 問題 | 位置 | 建議 |
|---|---|---|---|---|
| UX-6 | P1 | 這輪沒送出的人點卡片沒有反應，也沒說明為什麼不能貼表情 | [SwRevealBoard.vue:71-76](../vue-app/src/apps/same-word/components/SwRevealBoard.vue#L71-L76) | 卡片區上方一行小字「這輪你沒送出，不能貼表情」 |
| UX-7 | P1 | 房主在翻牌動畫進行中就能按「下一輪」，其他人還沒看完就被切走，表情也來不及貼 | [SwPromptPhase.vue:46-48](../vue-app/src/apps/same-word/components/SwPromptPhase.vue#L46-L48) | 翻牌完成前按鈕停用（或顯示「翻牌中…」），翻完才可跳過 |
| UX-8 | P2 | 分數榜並列第一時只有排序第一的人有 👑 | [SwScoreboard.vue:6](../vue-app/src/apps/same-word/components/SwScoreboard.vue#L6) | 所有並列最高分（且 > 0）都戴冠 |
| UX-9 | P2 | 揭曉時看不到自己這輪得幾分、排名變化，只能在一排小膠囊中找自己 | [SwScoreboard.vue](../vue-app/src/apps/same-word/components/SwScoreboard.vue) | 橫幅下方加一行個人摘要：「你 +2，目前第 2 名」 |

### 2.3 結算

| ID | 優先 | 問題 | 位置 | 建議 |
|---|---|---|---|---|
| UX-10 | P1 | 結算沒有逐題回顧，玩家最想看的「每題大家寫了什麼」在結算頁看不到（`view.rounds` 其實都在） | [SwResultBoard.vue](../vue-app/src/apps/same-word/components/SwResultBoard.vue) | 新增可收合的「每題回顧」：題目 + 同詞組 + 落單詞，沿用揭曉的群組配色 |
| UX-11 | P1 | 結算頁沒有個人化，12 人局要在熱力圖裡找自己 | 同上 | 頂部加「你的這局」卡片：名次、最佳拍檔、默契指數 |
| UX-12 | P2 | 房主提前結算時，題目／接龍結算頁沒說明（接句結算有「房主提前結束」） | [SwResultBoard.vue:4-15](../vue-app/src/apps/same-word/components/SwResultBoard.vue#L4-L15) | 依 `endReason === 'host'` 顯示「房主提前結算 · 完成 N 題」 |
| UX-13 | P2 | 非房主只看到「等房主回大廳…」，沒有離開或分享結果的動作 | [SameWordRoomPage.vue:62-65](../vue-app/src/apps/same-word/pages/SameWordRoomPage.vue#L62-L65) | 加「複製結果」（文字版：默契王、最佳拍檔、我的排名），接句結算已有複製整段話，可共用作法 |

### 2.4 接句

| ID | 優先 | 問題 | 位置 | 建議 |
|---|---|---|---|---|
| UX-14 | P1 | 投票人數只顯示「3 人投過票」，沒有分母，不知道還要等多久；全員投完也要等滿倒數 | [SwRelayStory.vue:19](../vue-app/src/apps/same-word/components/SwRelayStory.vue#L19) | 改「3 / 5 人投過票」；全員都投過票時讓房主按鈕更醒目（自動提早公布見 §6 D-3） |
| UX-15 | P2 | 自己卡住了沒有回饋，輪到下一位時畫面直接換掉 | [SwRelayTurn.vue](../vue-app/src/apps/same-word/components/SwRelayTurn.vue) | 卡住時顯示一行「時間到，這段算卡住」，並播 `miss` 音效 |
| UX-16 | P2 | 伺服器有算 `poopSegments`，前端沒用；結算只標出最佳一接 | [SwRelayResult.vue:34-40](../vue-app/src/apps/same-word/components/SwRelayResult.vue#L34-L40) | 每段明細也標出「最臭一接」，增加笑點 |

---

## 3. 設計一致性

同一個遊戲目前有兩套視覺語言。接句模式（較晚寫）已改用 v2 設計系統（`tile`、`text-ink`、`bg-fill`、`font-display`、SVG 圖示、膠囊按鈕），與專案中較新的狼人殺、步步為營、點格子一致；題目模式、接龍模式、結算頁仍用舊樣式（`game-card`、`text-heading`、`text-body`、`text-label`、`btn-primary`、大量 emoji 圖示）。玩家在同一個房間切換模式時，會看到兩種卡片、按鈕與字體。

| ID | 優先 | 問題 | 位置 | 建議 |
|---|---|---|---|---|
| DS-1 | P1 | 卡片、文字色、按鈕兩套並存 | `SwPromptPhase`、`SwPrompt`、`SwWriteBox`、`SwRevealBoard`、`SwScoreboard`、`SwResultBoard`、`SwPairMatrix` | 全部改用 `data/ui.js` 的 `tile`、`primaryBtn`、`secondaryBtn` 與 v2 文字 token（`text-ink` / `text-ink-muted` / `text-ink-faint`）。對照表見下 |
| DS-2 | P1 | 寫死的色碼：`#34D399`、`#FBBF24`、`#FB7185`，以及 `text-lemon`、`text-ruby`、`--color-neon-purple` | [SwScoreboard.vue:9](../vue-app/src/apps/same-word/components/SwScoreboard.vue#L9)、[SwResultBoard.vue:38](../vue-app/src/apps/same-word/components/SwResultBoard.vue#L38)、[SwResultBoard.vue:102](../vue-app/src/apps/same-word/components/SwResultBoard.vue#L102)、[SwWriteBox.vue:49-50](../vue-app/src/apps/same-word/components/SwWriteBox.vue#L49-L50) | 改用語意 token：`text-success-text`、`bg-brand`、`text-warning-ink`、`text-danger-ink`。倒數環與接句倒數條共用同一組急迫色 |
| DS-3 | P1 | 同一種「加分」在揭曉卡用 `text-success-text`，在分數榜用 `text-[#34D399]` | 同上 | 統一為 `text-success-text` |
| DS-4 | P1 | 倒數有兩種：書寫是圓環 + 紫色，接句是橫條 + 灰色；急迫時的顏色 class 也不同 | [SwWriteBox.vue:4-13](../vue-app/src/apps/same-word/components/SwWriteBox.vue#L4-L13)、[SwRelayTurn.vue:21-28](../vue-app/src/apps/same-word/components/SwRelayTurn.vue#L21-L28) | 抽出 `SwTimer.vue`，支援 `ring` / `bar` 兩種外觀但共用顏色、滴答音效與 `aria` 寫法 |
| DS-5 | P2 | 圖示：題目／結算用 emoji（📊 💘 🤝 🏆），接句用 SVG（`SwVoteIcon`） | `SwResultBoard`、`SwRelayResult` | 段落標題改用 SVG 圖示或 `SwArt` 素材；emoji 保留在遊戲內容本身（表情反應、稱號） |
| DS-6 | P2 | 終局分數 `[6, 4, 2]` 在前端寫死，與 `protocol` 的 `convergePoints` 重複 | [SwPrompt.vue:54](../vue-app/src/apps/same-word/components/SwPrompt.vue#L54) | 從 `constants.js` 匯出 `CONVERGE_POINTS` 使用 |
| DS-7 | P2 | 兩個不同動畫都叫 `sw-pop`：揭曉的放大回彈（scoped）與接句的淡入上移（全域 `<style>`）。目前靠 scoped 改名才沒撞到 | [SwRevealBoard.vue:154-163](../vue-app/src/apps/same-word/components/SwRevealBoard.vue#L154-L163)、[SwRelayStory.vue:93-97](../vue-app/src/apps/same-word/components/SwRelayStory.vue#L93-L97) | 改名為 `sw-group-pop`、`sw-segment-in`，接句的那個也改成 scoped |
| DS-8 | P2 | 文件落後：`same-word-ui-assets-animation.md`、`same-word-image-prompts.md` 仍是 v3；`SwPrompt` 的 `kind` 註解漏了 `'chain'` | `docs/`、[SwPrompt.vue:41](../vue-app/src/apps/same-word/components/SwPrompt.vue#L41) | 隨 B 階段一併更新，v3 段落標為已過時或刪除 |

**DS-1 舊→新對照（實作時依此替換）**

| 舊 | 新 |
|---|---|
| `game-card !p-4` | `tile`（`data/ui.js`） |
| `text-heading` | `text-ink` |
| `text-body` | `text-ink-muted` |
| `text-label` | `text-ink-faint` |
| `btn-primary` | `primaryBtn` |
| `btn-ghost-sm` | `secondaryBtn`（或新增 `ghostBtn`） |
| `bg-card` + `border-border` | `bg-fill` + `shadow-[inset_0_0_0_1px_var(--color-hairline)]` |
| `badge` / `badge-me` | 膠囊：`rounded-full bg-fill px-3 py-1` / 選中加 `bg-brand-soft` |

---

## 4. 邊界狀況

| ID | 優先 | 情境 | 目前行為 | 預期行為 | 處理 |
|---|---|---|---|---|---|
| EC-1 | P0 | 接句中非輪到的人離開 | 輪到的人被換掉，倒數不重設 | 輪到的人不變 | BUG-1 |
| EC-2 | P1 | 第 1 題書寫中房主提前結算（`promptsDone = 0`） | 熱力圖全是 0%、每格都是「💔 死對頭」；默契指數全 0% | 顯示「還沒完成任何題目」，隱藏拍檔、死對頭、默契指數與熱力圖，只留分數榜 | 前端依 `result.promptsDone` 判斷；伺服器 `buildResult` 在 0 題時 `matrix` 回空陣列 |
| EC-3 | P1 | 書寫中有人斷線 | 其他人全送出後仍等滿倒數，畫面無提示 | 看得出在等斷線的人 | UX-1；規則見 §6 D-1 |
| EC-4 | P1 | 接句輪到的人斷線 | 每一圈都白等一整棒（例如 8 秒），段落記為卡住 | 盡快跳過 | §6 D-2 |
| EC-5 | P1 | 接龍上一輪全員空白 | 沒有線索詞 | 沿用更早一輪或起始題目 | BUG-5 |
| EC-6 | P1 | 同一人連續接兩棒（目前只會因 BUG-1 發生） | `isMine` 沒變，輸入框不清空、防連按旗標 `sent` 仍是 true，送不出去 | 每換一棒都重置輸入 | 以 `relay.done` 為重置依據，不只看 `isMine` 變化（[SwRelayTurn.vue:137-148](../vue-app/src/apps/same-word/components/SwRelayTurn.vue#L137-L148)） |
| EC-7 | P1 | 全形英文輸入 | 前端擋下 | 接受 | BUG-4 |
| EC-8 | P2 | 12 人、每人 5 次接句 | 60 段；投票清單 60 列、整局最長約 30 分鐘 | 長度可預期 | 大廳依人數限制可選的「每人接幾次」，總段數上限 36；預估時間已有，超過 10 分鐘標示提醒 |
| EC-9 | P2 | 12 人局熱力圖 | 12×12 格，格子 36 px，小於 44 px 觸控下限；`aria-label` 沒有百分比 | 好點、讀屏可用 | 8 人以上改為「選一個人 → 列出他與每個人的默契」清單；格子 `aria-label` 加入數值 |
| EC-10 | P2 | 揭曉時房主立刻按下一輪 | 表情來不及貼 | 至少看完翻牌 | UX-7 |
| EC-11 | P2 | 終局挑戰中只剩 2 人 | 可進行，但兩人同詞就成功，分數加成與多人局相同 | 規則一致即可，在規格註明 | 文件 |
| EC-12 | P2 | 遊戲中途加入的觀戰者 | 看得到目前畫面，但不知道前面幾題發生什麼 | 可回顧 | UX-10 的「每題回顧」在遊戲中也提供給觀戰者（收合） |

---

## 5. 執行計畫

### 階段 A：修缺陷（不改規則）— 約 2 天

| 項目 | 內容 | 工作量 |
|---|---|---|
| ✅ A1 | BUG-1 接句游標重構 + EC-6 前端輸入重置 + 測試 | M |
| ✅ A2 | BUG-2 計分失敗回大廳 | S |
| ✅ A3 | BUG-3 大廳規則重寫 | S |
| ✅ A4 | BUG-4 前後端詞正規化一致（移到 protocol 或共用函式） | S |
| ✅ A5 | BUG-5 / EC-5 線索回退 | S |
| ✅ A6 | EC-2 零題結算 | S |

**驗收**：`npm test`（server 單元＋整合）全過；新增測試涵蓋 A1、A5、A6；手動以 3 個瀏覽器分頁跑一局接句，中途關掉非輪到者的分頁，輪到的人與倒數不變。

### 階段 B：視覺統一 — 約 2–3 天

| 項目 | 內容 | 工作量 |
|---|---|---|
| ✅ B1 | DS-1 題目／接龍書寫與揭曉改 v2 token | M |
| ✅ B2 | DS-1 結算頁、熱力圖改 v2 token；DS-5 標題圖示 | M |
| ✅ B3 | DS-2、DS-3 色碼收斂為語意 token | S |
| ✅ B4 | DS-4 抽出 `SwTimer.vue` | S |
| ✅ B5 | DS-6、DS-7、DS-8 常數、動畫命名、文件 | S |

**驗收**：亮色與暗色主題各截圖比對三種模式的書寫、揭曉、結算畫面；`grep` 不再出現 `game-card`、`text-heading`、`text-body`、`text-label`、`#[0-9A-F]{6}`（`GROUP_COLORS` 除外，見 §6 D-5）；手機寬度 375 px 無水平捲動。

### 階段 C：體驗強化 — 約 3 天

| 項目 | 內容 | 工作量 |
|---|---|---|
| ✅ C1 | UX-1 斷線狀態顯示（只做顯示，不改規則） | S |
| ✅ C2 | UX-2 錯誤提示改到輸入框下方、接龍用過的詞前端先擋 | S |
| ✅ C3 | UX-3、UX-5 題目卡瘦身 | S |
| ✅ C4 | UX-6、UX-7、UX-8、UX-9 揭曉細節 | M |
| ✅ C5 | UX-10 每題回顧（結算＋觀戰者） | M |
| ✅ C6 | UX-11、UX-12、UX-13 結算個人化與分享 | M |
| ✅ C7 | UX-14、UX-15、UX-16 接句細節 | S |
| ✅ C8 | UX-4 滴答音效、EC-9 熱力圖可用性 | S |

**驗收**：每項在 3 人局實際玩一次；鍵盤可完成送出、貼表情、投票；`prefers-reduced-motion` 下沒有動畫但流程完整。

### 階段 D：規則調整（決策見 §6）

D-1 斷線縮短書寫倒數、D-2 斷線縮短接句一棒、D-4 允許數字、D-7 開放揭曉停留、EC-8 接句段數上限，以及 D-3／D-5／D-6 的文件化。預估約 1.5 天。✅ 已完成。

**實作順序**：A → D → B → C（D 動到伺服器規則，先於視覺改造；B 先統一樣式，C 的新元件直接用新樣式寫）。

**每個階段完成後**：更新 `docs/same-word-spec.md`（§4 待辦、相關規則段落與「最後更新」日期）。

---

## 6. 決策（已定案：全部採用「建議」欄）

| ID | 問題 | 選項 | 定案 |
|---|---|---|---|
| D-1 | 書寫中有人斷線，其他在線的人都送出了，要不要提早揭曉？ | (a) 維持等滿倒數 (b) 在線者全送出就把倒數縮到 5 秒 (c) 立刻揭曉 | **(b)**：給斷線者短暫重連機會，又不讓整桌乾等。斷線者這輪視為空白 |
| D-2 | 接句輪到的人斷線，要不要跳過？ | (a) 維持等滿一棒 (b) 斷線者的那棒只等 3 秒 (c) 直接記卡住換人 | **(b)**：與 D-1 一致，保留重連空間 |
| D-3 | 接句投票全員都投完，要不要自動提早公布？ | (a) 不要，等房主或倒數 (b) 全員對每段都表態後自動公布 | **(a)＋UX-14 的醒目提示**：「投完」不好定義（不投某段也是一種選擇），交給房主 |
| D-4 | 詞的格式要不要放寬？目前不接受數字、空白、符號，例如「7-11」「101」「ice cream」「iPhone 15」都寫不出來 | (a) 維持 (b) 允許數字 (c) 允許數字與單一空白，比對時去空白 | **(b)**：題庫中有些題目答案自然是數字（樓層、年份）；空白會讓「icecream / ice cream」判定變複雜，先不開 |
| D-5 | 同詞群組 6 色（`GROUP_COLORS`）要不要進設計 token？ | (a) 保留在遊戲內，作為遊戲內容色 (b) 改用設計系統的分類色 | **(a)**：群組色是遊戲資訊，不是介面色；但要在亮暗主題下各檢查一次對比 |
| D-6 | 接句中離場者已投的票是否計入？（BUG-6） | (a) 計入 (b) 排除 | **(a)**，寫進規格 |
| D-7 | 揭曉停留時間（`revealSeconds`）要不要開放給房主調？ | (a) 不開放 (b) 開放 5／10／15 秒 | **(b)**：表情反應多的團需要更長時間，伺服器已支援，只差大廳 UI |

---

## 7. 不在本計畫內

- 共用房間模組（暱稱、踢人、房主轉移、斷線橫幅）的行為與樣式。
- 題庫內容汰換與平衡模擬（規格 §4 已列，需試玩資料）。
- 新模式、玩家自訂題目。
- 簡繁轉換或同義詞判定（規格明確不支援）。

---

## 8. 風險

| 風險 | 緩解 |
|---|---|
| A1 改動接句狀態結構，影響進行中的房間 | 遊戲狀態只在記憶體，部署時進行中的房間本來就會回大廳；整合測試補一局完整接句 |
| B 階段大量換 class，容易漏掉暗色主題 | 每個元件換完就在兩種主題截圖；驗收清單用 `grep` 檢查殘留舊 class |
| C5 每題回顧在 12 人 × 10 題時內容很長 | 預設收合，只展開最後一題；每題只列同詞組與落單數 |

---

## 9. 實作規格（A–D 逐項）

共通規則：

- 不改共用模組（`server/room`、`server/lib`、`vue-app/src/shared`）。需要的資料從 `kit`（`isConnected` 等）或現有視圖取得。
- 純規則放 `server/same-word/logic/`（純函式、`now` 由呼叫端注入）；計時器與「誰在線」的判斷放 `index.js`。依賴方向維持 `core ← result / chain ← prompts / relay ← view ← gameLogic`。
- 前後端共用的常數放 `server/protocol/same-word.json`（只放 JSON 資料）。
- 每個階段結束跑：`cd server && npm test`、`cd vue-app && npm run build`，兩者都要過。
- 註解、UI 文字用繁體中文，跟隨既有語氣。不 commit。

### 階段 A

**A1　接句游標（BUG-1、EC-6）**

伺服器 `logic/relay.js`：

- `game.relay` 新增 `cursor`：目前輪到 `order` 中第幾位。`startRelay` 設為 0。
- 新增內部函式 `advanceCursor(game)`：從 `cursor + 1` 往後循環，找第一個不在 `leftIds` 的人；找不到就維持原值。
- `relayWriter(game)`：`phase === 'relay'` 時回傳 `order[cursor]`，不再用取模計算。
- `pushSegment`：還沒接完時呼叫 `advanceCursor`，再重設 `turnStartedAt` 和 `turnEndsAt`。
- `leaveRelay`：只有離開者 === 目前輪到的人時才 `advanceCursor` 並重新計時，回傳 `writerChanged: true`；否則什麼都不動。
- 新增 `turnsUntil(game, playerId)`：從 `cursor` 起循環走訪在場玩家，最多走 `total - segments.length` 步。回傳 0 代表現在就輪到他；n 代表再 n 棒；剩下的段數內輪不到就回傳 `null`。

`logic/view.js` 的 `relayView`：`phase === 'relay'` 時加上 `turnsUntilMe: turnsUntil(game, viewerId)`。

前端 `SwRelayTurn.vue`：

- 刪除本地的 `turnsUntilMe` 計算，改用 `relay.turnsUntilMe`。文案對應：`1` 顯示「下一棒就是你」、`> 1` 顯示「再 n 棒」、`null` 顯示「你的部分寫完了」。
- 輪到我時的重置（清空輸入、`sent = false`、聚焦、提示音）改成 `watch(() => [isMine.value, props.relay.done])`，只要是輪到我且 `done` 改變就重置。同一人連續接兩棒時也會重置。

測試（`tests/unit/same-word/gameLogic.test.js`）：4 人、順序固定，分別測「輪到者前面的人離開」「後面的人離開」「輪到的人離開」，斷言 `relayWriter`、`turnEndsAt`、`writerChanged` 都符合預期。另外補一個 `turnsUntil` 的測試。

**A2　計時回呼出錯就回大廳（BUG-2）**

`index.js`：`settle`、`scheduleTurn` 裡的 `timeoutTurn`、`scheduleVoting` 裡的 `endVoting`，在 `catch` 內 `console.error` 後改呼叫 `backToLobby(roomId, game, '遊戲發生錯誤，回到大廳。')`。`scheduleVoting` 目前沒有 try/catch，要補上。

**A3　大廳規則重寫（BUG-3）**

`SameWordLobbyPage.vue` 的 `RULES` 改成四條：

1. 題目模式：每題同時寫一個詞，同詞 k 人各得 k−1 分，全員同詞再加分。
2. 最後有終局挑戰：全員合作，往中間靠攏寫出同一個詞。
3. 接龍模式：只有第 1 輪有題目，之後看上一輪大家的詞接下去，用過的詞不能再寫。
4. 接句模式：輪流接三個字、只看得到上一段，最後揭曉整段話並投票。

文字可以潤飾，但內容要符合 `same-word-spec.md`。

**A4　詞的正規化前後一致（BUG-4，併入 D-4）**

`vue-app/.../data/constants.js` 新增 `normalizeWord(raw)`，行為與伺服器 `core.normalizeWord` 相同：trim，並把全形英文（D-4 起含全形數字）轉成半形。`checkWord` 先正規化再驗證長度與格式。`SwWriteBox` 送出時送正規化後的字串。

**A5　線索回退（BUG-5、EC-5）**

只改前端。`SwPromptPhase.vue` 的 `prevWords` 改成從 `view.rounds` 由後往前找，取第一個至少有一個非空詞的輪次，並另外算出 `clueRound`（第幾輪）。

- 找到的輪次不是上一輪時：`SwPrompt` 顯示「上一輪沒有人寫，沿用第 N 輪的詞」。
- 所有輪次都沒有詞時：接龍顯示起始題目 `view.rounds[0].prompt`，終局顯示最後一個題目輪的 `prompt`，並加註「大家都還沒寫過詞，先從題目想」。

**A6　零題結算（EC-2）**

- 伺服器 `buildResult`：`promptsDone === 0` 時 `matrix` 回空陣列（`bestPairs`、`worstPairs` 本來就是空的）。
- 前端 `SwResultBoard.vue`：`result.promptsDone === 0` 時隱藏最佳拍檔、死對頭、個人默契指數、熱力圖，改顯示一張卡「還沒完成任何題目，沒有默契資料」。分數榜照常顯示。
- 單元測試：第 1 題書寫中呼叫 `finishNow`，斷言 `matrix` 為空陣列。

### 階段 D

**D-1　書寫中有人斷線：在線者全送出就縮短到 5 秒**

- `logic/core.js` 新增常數 `OFFLINE_GRACE_MS = 5000`（伺服器專用，不放 protocol）。
- `logic/prompts.js` 新增 `shortenWriting(game, now, ms)`：`phase === 'writing'` 且 `roundEndsAt - now > ms` 時，把 `roundEndsAt` 設為 `now + ms` 並回傳 `true`；否則回傳 `false`。從 `gameLogic.js` 匯出。
- `index.js` 新增 `checkOffline(roomId, game)`：書寫階段中，若有參與者斷線、所有在線參與者都已送出，而且不是全員都已送出，就呼叫 `shortenWriting`。有縮短的話執行 `scheduleWriting`，並 `notice(roomId, '等斷線的玩家 5 秒')`。
- `checkOffline` 的呼叫時機：`submit` 之後（沒有全員送出時）、`onPlayerLeft` 的 `disconnect` 分支、`handleLeft` 之後。重連不會把時間加回來。
- 單元測試 `shortenWriting`：剩餘時間大於 ms 時縮短；剩餘時間小於等於 ms 時不變。

**D-2　接句輪到斷線的人：只等 3 秒**

- `core.js` 新增 `OFFLINE_TURN_MS = 3000`；`relay.js` 新增 `shortenTurn(game, now, ms)`，規則同 `shortenWriting`，改用 `relay.turnEndsAt`。
- `index.js`：`scheduleTurn` 在 `phase === 'relay'` 設定計時器之前，若 `relayWriter` 斷線就先 `shortenTurn`。`onPlayerLeft` 的 `disconnect` 分支中，若斷線者正是接句中輪到的人，也執行 `shortenTurn` 再 `scheduleTurn`。
- 前端：`SwRelayTurn` 等待畫面中，若 `online[writerId] === false`，顯示「（斷線中，3 秒後跳過）」。`online` 由 `SameWordRoomPage` 經 `SwRelayPhase` 傳入。

**D-3　投票不自動提早公布**

只做 C7 的人數顯示，規則不變。

**D-4　允許數字**

- `protocol/same-word.json`：`wordPattern` 改為 `^[一-鿿A-Za-z0-9]+$`。
- 伺服器 `normalizeWord` 與前端 A4 的 `normalizeWord`：全形 `０-９` 一併轉半形。
- 錯誤訊息改為「請輸入中文、英文或數字（1–12 字）」（`prompts.js` 的 `BAD_WORD`），前端 `checkWord` 改為「請輸入中文、英文或數字」。
- `SwWriteBox` 的 placeholder 不變。
- 單元測試：`101`、`７-11` 不合法（有連字號）、`７11` 合法並正規化為 `711`、`3C` 合法。
- 更新 `same-word-spec.md` §2.2。

**D-5　群組色保留**

`GROUP_COLORS` 留在 `constants.js`，加註「遊戲內容色，非介面色」。B 階段完成後在亮色主題確認群組卡文字（`text-ink`）可讀；不可讀時只調整 `color-mix` 的比例。

**D-6　離場者的票計入**

程式不改。`same-word-spec.md` §2.1.2 投票段補一句「中途離開者已投的票仍計入」。

**D-7　開放揭曉停留**

- `constants.js` 新增 `REVEAL_PRESETS = [5, 10, 15]`。
- `SwLobbySettings`：題目模式與接龍模式顯示「揭曉停留」下拉，寫法同「思考時間」，用 `choices()` 保留自訂值。
- 更新 `same-word-spec.md` §2.6 表格，拿掉「大廳 UI 未開放」。

**EC-8　接句段數上限 36**

- `protocol/same-word.json` 新增 `"relayMaxSegments": 36`。
- 伺服器 `startRelay`：`total = Math.min(人數 × laps, relayMaxSegments)`。
- 前端 `SwLobbySettings`：「每人接幾次」的選項文字顯示實際段數 `min(n × 人數, 36)`；超過上限的選項標註「（上限 36 段）」。
- 單元測試：12 人、laps 5 → `total === 36`。
- 更新規格 §2.1.2。

### 階段 B

依 §3 的 DS-1 對照表替換 class。

- `data/ui.js` 新增 `ghostBtn`：`${base} bg-transparent text-ink-muted enabled:hover:bg-fill`，取代 `btn-ghost-sm`。
- 要改的元件：`SwPromptPhase`、`SwPrompt`、`SwWriteBox`、`SwRevealBoard`、`SwReactTarget`、`SwScoreboard`、`SwResultBoard`、`SwPairMatrix`、`SameWordRoomPage`。
- DS-2：急迫色統一為 `normal: text-ink`、`warn: text-warning-ink`、`danger: text-danger-ink`；倒數環 `stroke` 用 `var(--color-brand)` / `var(--color-warning-ink)` / `var(--color-danger-ink)`。分數條用 `bg-brand`；默契條用 `bg-brand`，或保留粉紅但改用 token（`--color-neon-rose`）。
- DS-3：加分一律用 `text-success-text`。
- DS-4：新增 `components/SwTimer.vue`。
  - props：`endsAt`、`total`（秒）、`now`、`variant: 'ring' | 'bar'`、`tick`（是否響滴答）。
  - 內含急迫色、`role="timer"`、最後 3 秒滴答音效。
  - `SwWriteBox` 改用 `ring`、`SwRelayTurn` 改用 `bar`。
  - `SwWriteBox` 原本收 `seconds`，改成由父層傳 `endsAt`、`now`，或在 `SwTimer` 外自行換算，二選一，保持簡單即可。
- DS-5：結算各段標題的 emoji（📊 🤝 等）移除，標題文字保留。有 `SwArt` 素材的照舊使用。稱號、表情反應的 emoji 保留。
- DS-6：`constants.js` 匯出 `CONVERGE_POINTS = shared.convergePoints`，`SwPrompt` 改用它。
- DS-7：揭曉動畫改名 `sw-group-pop`；`SwRelayStory` 的動畫改名 `sw-segment-in`，`<style>` 改為 `scoped`，並確認 Tailwind 任意值 `animate-[sw-segment-in_...]` 在 scoped 下仍有效。若無效，改用 scoped class 寫動畫。
- DS-8：`same-word-ui-assets-animation.md`、`same-word-image-prompts.md` 開頭加一段「⚠️ 本文件為 v3 敘述，現行規則見 same-word-spec.md」；`SwPrompt` 的 `kind` 註解補上 `'chain'`。
- 完成後：`grep -rnE "game-card|text-heading|text-body|text-label|btn-primary|btn-ghost-sm|#[0-9A-Fa-f]{6}" vue-app/src/apps/same-word` 只剩 `constants.js` 的 `GROUP_COLORS` 與 `heatColor`。

### 階段 C

**C1（UX-1）**　`SameWordRoomPage` 把 `view.online` 傳給 `SwPromptPhase`。送出狀態膠囊分三種：已送出、書寫中、斷線（灰底並標示「斷線」文字，不只靠顏色）。進度文字在有人斷線時加「（n 人斷線）」。

**C2（UX-2）**

- `SwWriteBox` 新增 `usedWords` prop。接龍時送出前比對（不分大小寫），用過就在提示行顯示「這個詞前面用過了」，不送出。
- 伺服器錯誤改到輸入框下方顯示：`SameWordRoomPage` 的 `state.error` watcher 中，若 `state.errorCode` 是 `WORD_USED`、`BAD_WORD`、`TIME_UP`、`BAD_SEGMENT`、`NOT_YOUR_TURN` 之一，且目前階段是 `writing` 或 `relay`，就把訊息寫進 `inlineError`（傳給 `SwWriteBox` 或 `SwRelayTurn` 的 `serverError` prop 顯示在提示行），不跳 toast。輸入內容改變時清掉。
- 實作前先讀 `createGameClient` 確認 `errorCode` 的來源與清除方式。

**C3（UX-3、UX-5）**　`SwPrompt` 移除題號（頂列已有），只保留模式標記（🔗 接龍／🎯 終局）。題目模式的玩法提示只在 `promptIndex === 1` 顯示。揭曉卡上方的 `roundLabel` 移除，題目文字保留。

**C4**

- UX-6：`SwRevealBoard` 中，若 `canReact` 為真但我這輪沒有詞，卡片區上方顯示「這輪你沒送出，不能貼表情」。
- UX-7：房主的「下一輪」按鈕在 `!flipped` 時 `disabled`，文字顯示「翻牌中…」。
- UX-8：`SwScoreboard` 中，所有分數等於最高分且大於 0 的人都戴 👑。
- UX-9：揭曉時，參與者在分數榜上方看到一行「你這輪 +x，目前第 n 名」（並列時寫「並列第 n」）。

**C5（UX-10、EC-12）**　新增 `components/SwRoundHistory.vue`。

- props：`rounds`、`names`、`myId`。
- 每輪一列：題目（接龍寫「接龍第 N 輪」、終局寫「終局第 N 次」）、同詞組（詞 + 人名，使用群組色）、落單與空白（人名：詞）。
- 用 `<details>` 收合，預設只展開最後一輪。
- 使用位置：結算頁（`SameWordRoomPage` 把 `view.rounds` 傳入，放在 `SwResultBoard` 之後）；遊戲中觀戰者在 `SwPromptPhase` 底部看得到（整塊預設收合）。

**C6**

- UX-11：`SwResultBoard` 新增 `myId` prop。參與者在頂部看到「你的這局」卡片：
  - 名次（並列處理同 C4）。
  - 最佳拍檔：`matrix` 中含我、`value` 最高且大於 0 的那一位；沒有就寫「還沒遇到同頻的人」。
  - 個人默契指數。
  - `promptsDone === 0` 時不顯示。
- UX-12：`endReason === 'host'` 時，冠軍卡上方顯示「房主提前結算 · 完成 N 題」（接龍寫「N 輪」）。
- UX-13：`data/` 新增 `copyText(text)`，抽出 `SwRelayResult` 現有的 clipboard 加 `window.prompt` 備援寫法，兩處共用。題目／接龍結算新增「複製結果」按鈕（房主、非房主都有），內容為多行純文字：

  ```
  【同詞相遇】
  默契王：A（12 分）
  最佳拍檔：A × B（80%）
  我：第 2 名
  ```

**C7**

- UX-14：伺服器 `relayView` 的 `voters` 只計在場參與者；另外下發 `voterTotal = participantsOf(game).length`。前端顯示「x / N 人投過票」。全員都投過票時，房主的公布按鈕旁加一行「大家都投完了」。
- UX-15：`SwRelayTurn` 監看 `relay.done`。若上一棒是我而且 `turns[done-1].timeout` 為真，顯示 3 秒「時間到，這段算卡住」，並 `playSfx('miss')`。
- UX-16：`SwRelayResult` 的每段明細中，`poopSegments` 內的段落標「最臭一接」，底色用 `bg-fill` 加細框區分，不要和最佳一接的 `bg-brand-soft` 混淆。

**C8**

- UX-4：`SwWriteBox` 中，已送出且輸入框內容等於 `myWord` 時不響滴答。
- EC-9：`SwPairMatrix`
  - 每格 `aria-label` 加上 `${value}%`。
  - 少於 8 人：格子改 `size-11`。
  - 8 人以上：改為清單模式，上方一排人名膠囊（預設選我，觀戰者預設選第一位），下方列出選中者與每個人的百分比與稱號，依百分比排序。

### 收尾

- 更新 `same-word-spec.md`：§2.1.2（D-6、EC-8）、§2.2（D-4）、§2.6（D-7）、§2.7 邊界（D-1、D-2）、§3 架構（新增元件 `SwTimer`、`SwRoundHistory`）、§4 待辦（移除已完成項）、最後更新日期。
- 本計畫書每個已完成項目在 §5 表格加 ✅。
