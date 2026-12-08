# 同詞相遇：題目驅動版（`same-word`）規格 v4

> 狀態：v4 已實作（題目、接龍、接句三種模式） | 日期：2026-12-08
> 參考：http://samewordgame.hikawa00.top/（同词相遇）、Herd Mentality（從眾牛）、Mind Meld
> 房間：沿用 `server/room`（`registerRoomHandlers`），不修改共用模組

---

## 1. 為什麼從 v3 改成 v4

v3 是「自由聯想 + 第幾輪首次相同決定稱號，未配對者剩 1 人才結束」。推論上的問題：

| 問題 | v4 的處理 |
|---|---|
| 沒有題目，12 人幾乎不可能憑空寫同一個詞 | 每輪一個題目（題庫 `server/same-word/prompts.js`），答案自然集中 |
| 人多時結束條件拖很久，已配對的人沒有目標 | 固定題數（預設 5 題），每題都計分，約 5 分鐘 |
| 只有結算才有回饋 | 每輪揭曉當場加分，書寫與揭曉畫面都有即時分數榜 |
| 揭曉一次全翻、要等房主按鈕 | 逐組翻牌（落單先翻、最大組最後翻）；揭曉後自動倒數進下一輪，房主可跳過 |
| 「與眾不同」是輸家卻當獎項 | 改為「🦄 最特別」小徽章（累計獨一無二次數），不影響勝負 |
| 離譜票是額外負擔 | 改成揭曉時的 emoji 反應（🤣 🤔 👏），不影響計分 |

保留原版精神：終局挑戰（Mind Meld）讓全員合作收斂到同一個詞。

---

## 2. 規則

### 2.1 一局流程

```
waiting ─開始→ writing ─全員送出／時間到→ revealed ─自動倒數／房主跳過→ writing …
                                                      └ 最後一步 → finished
```

1. **題目輪**（預設 5 題，3–10 可選）：每輪顯示一個題目，所有人同時寫一個詞（預設 30 秒；全員送出就提早揭曉）。
2. **終局挑戰**（可關，預設開）：題目輪結束後，全員合作，看上一輪每人寫的詞，往中間靠攏，寫出同一個詞。最多 3 次，全員同詞即成功並結束。
3. **揭曉**：翻牌後停留 `revealSeconds`（預設 10 秒）自動進下一步；房主可按「下一輪」跳過。
4. 房主可隨時「提前結算」（書寫中的本輪作廢）。

### 2.1.1 接龍模式（`mode: 'chain'`）

大廳可切換的第二個模式（預設仍是題目模式）：

- 固定 6 輪。只有第 1 輪給題目；第 2–6 輪沒有題目，畫面顯示上一輪大家寫的詞當線索，寫一個和它們都有關的新詞。
- 每輪計分與兩兩默契同 §2.3（同詞 k 人各 +(k−1)，6 輪計入默契比例）。
- **前面各輪出現過的詞不能再寫**（含第 1 輪），否則大家一直重複熱門詞就能無限拿分。
- 全員同詞：每人 +3 並**提早結束**（結算顯示「第 N 輪全員同詞通關」）。
- 沒有終局挑戰；`rounds`、`converge` 設定在此模式忽略，大廳自動隱藏。
- 剩不到 2 位在場玩家時結束。

### 2.1.2 接句模式（`mode: 'relay'`）

大廳可切換的第三個模式。不計分、不算兩兩默契，只頒獎。

```
waiting ─開始→ relay（輪流接）─接滿全部段數→ voting ─房主公布／時間到→ finished
```

**接句（`relay`）**

- 開始時從題庫（`server/same-word/relayThemes.js`）抽一個主題，接句順序隨機打亂。總段數 = min(開局人數 × `laps`, 36)（上限 `relayMaxSegments`，例如 12 人 × 5 次只接 36 段）。目前輪到誰由 `relay.cursor`（`order` 中的第幾位）決定，每接完一段往後找下一位在場者。
- 依順序輪流，每棒限時 `turnSeconds`。一段要剛好 3 個字（中文、英文或數字），標點 `，。！？、…～` 可夾在中間、不算字數，連標點最多 6 個字元。伺服器會去掉空白、把全形英數轉半形、半形 `, ? ! ~` 轉全形。
- **盲接**：只有輪到的人看得到上一段（往回找最近一段沒卡住的）。其他人只看得到進度、每段是誰寫的、有沒有卡住，以及自己寫過的段落。
- 時間到沒送出記成「卡住」，換下一位。倒數歸零後有 600 ms 網路寬限。

**投票（`voting`）**

- 揭曉整段話（卡住的段落跳過）。參與者可對別人的每一段按「讚」或「大便」，可改、可收回；不能投自己的或卡住的段落。
- 投票中不下發票數，只下發投過票的在場人數（`voters`）與在場總人數（`voterTotal`）。
- 中途離開者已投的票仍計入結算票數（投票是當下的真實反應）；獎項只頒給在場者。
- 不會因為全員投完而自動公布（「投完」不好定義），只在畫面提示房主。
- 投票時間 = 60 秒 + 每段 0.6 秒（總和無條件進位到整秒），房主可提早公布。

**結算獎項**（只計在場玩家，皆可並列；2 人以上時若全員並列就不頒）

| 獎項 | 欄位 | 條件 |
|---|---|---|
| 神接手 | `best` | 各段收到的讚加總最多（> 0） |
| 大便製造機 | `poop` | 收到的大便加總最多（> 0） |
| 閃電手 | `fastest` | 平均送出時間最短（至少接成一段） |
| 卡關王 | `stuck` | 卡住次數最多（> 0） |

結算另列整段話（可複製）、每段的作者／秒數／票數，並標出讚數最高的段落（`bestSegments`）；資料中也有 `poopSegments`。

**中途狀況**

- 輪到的人離開：游標往後找下一位在場者接手並重新計時；其他人離開不影響目前這一棒。總段數不變。
- 輪到的人斷線（座位保留）：這一棒只再等 3 秒（`OFFLINE_TURN_MS`），時間到記成卡住；重連不會把時間加回來。
- 房主在 `relay` 或 `voting` 提前結束：直接進結算，`relay` 中結束就沒有投票。

### 2.2 詞的限制與「相同」判定

中文字、英文字母與數字（`wordPattern`），1–12 字；英文不分大小寫，全形英文與數字轉半形（前後端用同一套 `normalizeWord`）；不接受空白與符號（「7-11」「ice cream」寫不出來）；不支援也不偵測簡體（「蘋果」≠「苹果」）；逾時未送出為空白，空白不等於任何詞。前後端都檢查，伺服器為準。

**v4 題目模式移除**「前幾輪用過的詞不能再寫」：有題目後不再需要，終局更需要重複大家寫過的詞。接龍模式保留此限制。

### 2.3 計分

| 情況 | 分數 |
|---|---|
| 同詞組 k 人（k ≥ 2） | 組內每人 +(k−1) |
| 全員同詞（題目輪，人數 ≥ 2） | 每人再 +3（心電感應） |
| 落單（題目輪，人數 ≥ 3） | 0 分，記一次 🦄（2 人局不計） |
| 終局第 1／2／3 次全員同詞 | 全場各 +6／+4／+2，成功即結束 |
| 終局 3 次都失敗 | 不扣分 |

終局中的部分同詞不計分、不累積兩兩默契。

### 2.4 兩兩默契與結算榜

兩人的默契值 = 題目輪中「寫出相同詞」的題數 ÷ 已揭曉題數（0–100%），稱號門檻（`CHEMISTRY_TIERS`）：

| 比例 | 稱號 |
|---|---|
| ≥ 90% | 💘 天生一對 |
| ≥ 75% | ✨ 心有靈犀 |
| ≥ 60% | 🤝 默契十足 |
| ≥ 45% | 😊 還算合拍 |
| ≥ 30% | 🌱 慢熟型 |
| ≥ 20% | 🔧 需要磨合 |
| ≥ 10% | 😅 勉強同頻 |
| ≥ 1% | 🩹 差點錯過 |
| 0% | 💔 死對頭 |

結算榜：🏆 默契王（最高分，可並列）、🎯 終局結果、📊 分數榜、💘 最佳拍檔（比例最高且 > 0，最多 3 組）、💔 頭號死對頭（比例最低，需有高低差，2 人局不列，依雙方總同詞數再固定雜湊排序）、🦄 最特別（獨一無二最多次）、🤣 離譜王（收到最多 🤣）、🤝 個人默契指數（與所有人比例平均）、N×N 熱力圖。同分排序用固定雜湊，結果可重現。

**圖片素材**（`vue-app/public/same-word/`，載入失敗不顯示破圖）

| 圖 | 位置 |
|---|---|
| `badge-t1`–`t8` | 最佳拍檔的稱號徽章 |
| `badge-unique`、`badge-outlier` | 最特別、離譜王 |
| `fx-crown` | 默契王 |
| `fx-heart`、`fx-thread` | 最佳拍檔的標題、第一組 |
| `fx-broken` | 頭號死對頭的標題 |
| `badge-magnet` | 個人默契指數最高者（可並列） |
| `fx-sparkle` | 揭曉橫幅：全員同詞 |
| `badge-loner` | 揭曉橫幅：沒有人想到一起 |

### 2.5 表情反應

揭曉階段每人可對「別人的詞」貼一個 emoji（🤣 🤔 👏），可換、可收回，不能對自己、空白或已離場者。只下發每張卡收到的個數，不公開是誰貼的。不影響計分，🤣 用來頒離譜王。

### 2.6 設定（`options`）

| 選項 | 值 | 預設 |
|---|---|---|
| `mode` | `prompts` / `chain` / `relay` | `prompts` |
| `rounds` | 3–10 題（僅題目模式） | 5 |
| `timerSeconds` | 15–180（題目、接龍模式） | 30 |
| `converge` | true / false（僅題目模式） | true |
| `revealSeconds` | 5–60（題目、接龍模式；大廳可選 5／10／15 秒） | 10 |
| `turnSeconds` | 5–30 秒（僅接句模式，每一棒） | 8 |
| `laps` | 1–5（僅接句模式，每人接幾次） | 2 |

玩家數 2–12。房間模組不保存建房 options，由房主進房後用 `sw:set-options` 設定。

### 2.7 邊界

- 中途離開：之後的輪次排除，已得分數與已成立的同詞保留（不進結算榜）；剩不到 2 人回到大廳；終局需要 ≥ 2 位在場玩家，否則跳過。
- 斷線：座位保留，逾時視為空白，重連後還原階段、倒數與自己已送出的詞。書寫中若所有在線者都已送出、但還有人斷線，倒數縮短到 5 秒（`OFFLINE_GRACE_MS`，斷線者這輪視為空白，重連不會把時間加回來）。畫面上送出狀態會標出「斷線」。
- 終局只剩 2 位在場玩家也照常進行，規則與多人局相同（兩人寫同詞就成功）。
- 第 1 題書寫中房主提前結算（`promptsDone = 0`）：結算只有分數榜，`matrix` 為空，前端不顯示拍檔、死對頭、默契指數與熱力圖。
- 接龍／終局的線索詞取最近一輪「至少有一個詞」的輪次；都沒有時接龍退回起始題目、終局退回最後一個題目。
- 遊戲中新加入者為觀戰者，結束後可升格。

---

## 3. 架構

```
server/protocol/
  same-word.json      前後端共用常數：人數、詞與段落規則、稱號門檻、計分常數、預設設定
server/same-word/
  index.js            registerNamespace：房間 hooks + sw:* 事件 + 計時器（書寫／揭曉／接句／投票）
  gameLogic.js        對外入口：重新匯出 logic/，並放跨模式分派 startGame / finishNow / leavePlayer
  logic/
    core.js           建局、設定、常數、共用工具
    prompts.js        題目輪與終局：書寫、揭曉計分、反應、nextRound（接龍共用）
    chain.js          接龍專屬規則：用過的詞、結束條件
    relay.js          接句：換棒、逾時、投票
    result.js         兩兩默契、結算榜、接句獎項、finishGame
    view.js           buildView（每人專屬視圖）
  prompts.js          題庫（題目、接龍模式）
  relayThemes.js      接句主題
server/tests/
  unit/same-word/gameLogic.test.js   單元測試
  integration/same-word.test.js      socket 整合測試
vue-app/src/apps/same-word/
  manifest.js
  pages/
    SameWordLobbyPage.vue
    SameWordRoomPage.vue     連線、暱稱遮罩、階段切換、toast
  components/
    SwLobbySettings.vue      大廳設定、玩法說明、預估分鐘數
    SwPromptPhase.vue        題目／接龍的書寫＋揭曉
      SwPrompt.vue、SwClueChips.vue、SwWriteBox.vue、SwRevealBoard.vue、SwReactTarget.vue、SwScoreboard.vue
    SwTimer.vue              倒數（ring／bar 兩種外觀，共用急迫色與滴答）
    SwRoundHistory.vue       每題回顧（結算頁、觀戰者）
    SwRelayPhase.vue         接句的輪寫＋投票
      SwRelayTurn.vue、SwRelayStory.vue
    SwResultBoard.vue        題目／接龍結算（個人卡、複製結果；含 SwPairMatrix.vue，8 人以上為清單模式）
    SwRelayResult.vue        接句結算
    SwVoteIcon.vue、SwArt.vue（裝飾圖）
  composables/        useSameWord.js、useNow.js（倒數用時間）
  data/               constants.js、ui.js（共用樣式 class）、copyText.js（複製到剪貼簿）
```

依賴方向：`core ← result / chain ← prompts / relay ← view ← gameLogic`，不可反向引用。

### Socket 事件（namespace `/same-word`）

| 方向 | 事件 | Payload |
|---|---|---|
| C→S | `sw:set-options` | `{ options }`（房主、大廳） |
| C→S | `sw:start` / `sw:finish-now` / `sw:restart` / `sw:next-round` | 僅房主；`next-round` 僅揭曉階段，等同跳過倒數 |
| C→S | `sw:submit` | `{ word }`（writing 可覆蓋） |
| C→S | `sw:react` | `{ targetId, emoji }`（revealed；`emoji: null` 收回） |
| C→S | `sw:segment` | `{ text }`（relay，僅輪到的人） |
| C→S | `sw:vote` | `{ index, value }`（voting；`value` 為 `up` / `poop`，`null` 收回） |
| C→S | `sw:end-voting` | 僅房主（voting） |
| C→S | `sw:sync` | 索取自己的視圖 |
| S→C | `sw:state` | 每人專屬視圖 |
| S→C | `sw:error` / `sw:notice` | — |

### 資訊隱藏

- `writing`：只下發 `submitted`（誰已送出）與自己的詞；不下發送出時間、別人的詞、未來的題目。
- `revealed` 後才下發該輪 `words`；反應只下發個數。
- 接句：`relay` 中只有輪到的人拿到上一段（`relay.prev`）；`voting` 起才下發全部段落，票數到結算才公開。

---

## 4. 待辦與已知限制

- 逐組翻牌節奏、揭曉停留秒數、各題的同詞機率可依試玩回饋調整。
- 題庫需依試玩結果汰換太開放或太冷門的題目；是否開放玩家自訂題目未定。
- `docs/same-word-ui-assets-animation.md`、`docs/same-word-image-prompts.md` 仍是 v3 敘述，檔頭已標註過時；現行素材用法見上方「圖片素材」。
- 同詞群組色（`GROUP_COLORS`）是遊戲內容色，不進設計 token；亮、暗主題下的文字對比需實機確認。
- 若要重做平衡：用 `game-designer` skill 寫模擬，調整終局分數與全員同詞加成。

---

*最後更新：2026-12-08（優化計畫 A–D 階段完成）*
