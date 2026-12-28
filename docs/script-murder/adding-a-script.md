# 新增一本劇本

不用改程式。放好檔案、重啟後端，大廳就會出現。

## 步驟

1. 複製 `server/script-murder/scripts/office-murder/`，資料夾改成新的 id（小寫英文加連字號）。還沒寫完時名稱前面加 `_`，伺服器會略過。
2. 改內容：

   | 檔案 | 內容 |
   |---|---|
   | `script.json` | 基本資料、規則、背景、序章、死者、地圖、地點。`id` 要和資料夾同名；`roles` 列出角色 id，順序決定顏色和發言順序（每一幕都由偵探第一個發言）；`order` 是大廳排序（小的在前，第一本是預設） |
   | `roles/<角色 id>.json` | 一個角色一個檔，含手冊 |
   | `acts.json` | 每一幕，`id` 從 0 連續編號 |
   | `clues.json` | 線索 |
   | `truth.json` | 真相旁白、時間線、記憶誤差、大家的秘密（`secrets`，選填）、結局短片（`film`，選填；沒寫就改放真相旁白） |

   每個欄位的意思見 [../script-murder-spec.md](../script-murder-spec.md) 第 3 節。

   文字裡可以加兩種標記（顏色在前端 `components/common/SmText.vue`）：`**…**` 是角色自己做過的事，或血字，紅字加滴血；`==…==` 是重要訊息，米白底深色字，像螢光筆塗過。
3. 圖片（WebP）放 `vue-app/public/script-murder/<id>/`，劇本裡只寫檔名。
4. 檢查：在 `server/` 執行 `node -e "require('./script-murder/scripts')"`。沒有訊息就是通過；寫錯會指出哪本、哪個角色或線索有問題。
5. 開發環境進大廳選這本，按「單人試玩」走一遍。

## 目前的限制

- 固定人數（角色數＝人數，最多 8 人）、恰好一名兇手。房間上限 8 人含主持人，8 人本就不能再加主持人。
- 平票一律算兇手勝（`finalVote.tie` 只能是 `killer`）。
- 序幕（第 0 幕）的旁白接在序章後面，玩家看完才翻開手冊；全員讀完手冊後輪流自我介紹。旁白適合放案件背景和手冊怎麼讀，不用寫「請自我介紹」。必說從第 1 幕開始；只有偵探可以寫第 0 幕的台詞（自我介紹，並請大家輪流介紹）。序幕不想討論就寫 `"discuss": false`。
- 偵探的 `mustSay` 是要說出口的台詞，給他自己看的提醒寫在 `cues`，兩段在畫面上分開。這一幕要問的題目只寫在偵探的 `mustSay`，不要寫進旁白或規則：由他口頭問，不在大家的畫面上列出來。

## 需要改程式的情況

- **新的環境音**：前端 `data/sounds.js` 的 `AMBIENTS` 加一種，再把名稱加進 `server/protocol/script-murder.json` 的 `ambients`。劇本不寫 `ambient` 就沒有環境音。
- **新的物證版型**：後端 `scripts/validate.js` 的 `CLUE_KINDS`、前端 `components/clues/SmEvidenceBody.vue` 和 `SmClueCard.vue` 的 `KIND_LABEL`。
