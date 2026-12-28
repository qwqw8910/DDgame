# 劇本殺（script-murder）— 實作規格 v1

> 設計背景：[script-murder/README.md](script-murder/README.md)。第一本劇本：[script-murder/office-murder.md](script-murder/office-murder.md)。
> 本文件是**程式要照著做的規格**；設計理由不在這裡重複。

---

## 1. 範圍（v1）

- 線上模式，每人一支手機。主持＝伺服器狀態機＋前端 TTS。
- 劇本固定人數（`players.min === players.max === roles.length`），角色**隨機分配**。
- 不做：私聊、內建語音、後台編輯、個人任務、AI 代念。

## 2. 檔案配置

| 位置 | 內容 |
|---|---|
| `server/script-murder/index.js` | `/script-murder` namespace（`lib/gameNamespace.js`），事件前綴 `sm`，appId `script-murder` |
| `server/script-murder/engine/` | 純邏輯狀態機：開局、推進、搜證、投票、結算。不碰 socket |
| `server/script-murder/view.js` | 依玩家身分裁切出每人可見的視圖（隱藏資訊的唯一出口） |
| `server/script-murder/scripts/index.js` | 劇本登記處：載入、驗證、產出公開目錄（catalog） |
| `server/script-murder/scripts/<id>/` | 劇本全文（含真相），一本一個資料夾。**只在後端** |
| `server/script-murder/bots.js` | 電腦玩家 |
| `server/protocol/script-murder.json` | 前後端共用常數：房間人數上限、階段名稱、預設秒數 |
| `vue-app/src/apps/script-murder/` | 前端 App（manifest / pages / components / composables / data） |
| `vue-app/public/script-murder/<id>/` | 劇本封面與地圖（WebP） |
| `server/tests/unit/script-murder/`、`server/tests/integration/script-murder.test.js` | 測試 |

完整的檔案地圖見 [script-murder/code-map.md](script-murder/code-map.md)。

## 3. 劇本 JSON 格式

下面是組合後的完整樣子。實際檔案拆成 `script.json`（基本資料；`roles` 只列角色 id）、`roles/<角色>.json`、`acts.json`、`clues.json`、`truth.json`，見 [script-murder/adding-a-script.md](script-murder/adding-a-script.md)。

```jsonc
{
  "id": "office-murder",
  "title": "辦公室謀殺案",
  "summary": "一句話簡介",
  "players": { "min": 5, "max": 5 },
  "durationMin": 90,
  "difficulty": "中等",
  "tags": ["現代", "本格", "新手友善"],
  "cover": "cover.webp",                       // 相對 public/script-murder/<id>/
  "rules": ["開場四條規則…"],                    // 封面規則，所有手冊共用
  "background": "共同背景（所有人看得到）",
  "order": 10,                                 // 選填：大廳排序，小的在前（沒寫＝100）；第一本是預設劇本
  "ambient": "office",                         // 選填：遊戲中的環境音，種類見 protocol 的 ambients；沒寫就沒有
  "maps": [{ "id": "3f", "name": "3F 採購部", "image": "map-3f.webp" }],
  "locations": [
    { "id": "office", "name": "辦公室", "map": "3f", "x": 40, "y": 55, "fromAct": 1 }  // x/y：熱點在地圖上的百分比座標；沒有 map 的地點只出現在清單；選填 "image": "loc-office.webp" 是搜證時的場景圖，不能畫出任何線索。名稱和圖到 fromAct 那一幕才送給玩家，之前畫面只寫第幾幕開放（主持人看得到全部）
  ],
  "roles": [{
    "id": "A", "name": "陳志遠", "title": "死者的同事",
    "faction": "innocent",                     // innocent | killer | detective
    "suspect": true,                           // 能不能被投票
    "voteWeight": 1,
    "searchBonus": 0,                          // 每幕額外搜證點
    "portrait": "portrait-A.webp",             // 選填：立繪檔名（相對 public/script-murder/<id>/），沒有就顯示名字第一個字；死者用 victim.portrait
    "book": {
      "intro": "你是誰…", "knowledge": ["…"], "memory": ["17:00 …"],
      "secret": ["…"],                         // 選填：你的秘密（標「不能說」）；不要混進 knowledge
      "ability": ["…"],                        // 選填：你的能力（例如偵探）
      "mustSay": { "1": ["…"], "2": ["…"] },   // 說給大家聽的台詞，第 N 幕開始時解鎖。偵探可以寫 "0"（序幕的自我介紹）
      "cues": { "1": ["…"] },                  // 選填：只給本人看的提醒，第 N 幕開始時解鎖（例如偵探怎麼主持、另外拿到私密線索）；不要寫進 mustSay，會被唸出來
      "advice": ["…"],                         // 選填（兇手建議）
      "goal": "…",
      "dig": ["…"],                            // 選填：你要挖的。只從角色自己知道的事出發，不要點名答案是誰
      "smear": ["…"],                          // 選填：可以潑的髒水，和 dig 合成同一段顯示（編號接著 dig 寫）。可以寫名字，但只能寫角色本來就認識的人；最後一句提醒潑出去的代價
      "hints": { "intro": "…" }                // 選填：覆寫手冊某段的「能不能說」註解（key：must/intro/secret/know/ability/mem/adv/goal/dig）
    }
  }],
  "acts": [{
    "id": 0, "title": "序幕", "narration": ["…"],
    "image": "act-0.webp",                     // 選填：自我介紹的主視覺。主體放正中間（其他幕的主體放中間偏左，手機直式才不會切掉）
    "search": false, "discuss": false, "poll": false   // discuss 沒寫＝有討論；序幕只自我介紹，寫 false 跳過
  }, {
    "id": 1, "title": "第一幕：命案現場", "narration": ["…"],
    "image": "act-1.webp",                     // 選填：本幕主視覺（換幕過場、本幕劇情卡片）；只能畫這一幕開場時已公開的資訊
    "search": true, "searchPoints": 2, "searchSec": 240, "discussSec": 600, "poll": true
  }],
  "clues": [{
    "id": "L1", "title": "文件櫃上的牛皮紙袋", "text": "…",
    "kind": "object",                           // 文件種類，決定前端版型：object 物品／report 鑑定報告／phone 手機紀錄／log 紀錄表／note 手寫筆記／photo 照片／statement 證詞（不是物證）／map 平面圖／memory 想起來的記憶（不是物證；一定要用 privateTo 發給本人，text 用 \n 分段）
    "head": null,                               // 選填：報告、紀錄表的抬頭；phone 是螢幕上的日期（例：04/12）
    "rows": null,                               // 選填：紀錄列 [{ "t": "17:50", "type": "call|missed|sms", "text": "…", "quote": "簡訊內容" }]（phone、log 用）
    "hand": null,                               // 選填：手寫字（筆記本、照片背面），用楷書顯示
    "location": "office", "act": 1,
    "deepOf": null,                             // 有值＝要在該卡上「深入調查」才拿得到
    "public": false,                            // true＝幕開始時直接公開給全員
    "privateTo": null                           // 角色 id：幕開始時直接發給該角色（偵探私密資訊）
  }],
  "finalVote": { "tie": "killer" },
  "truth": { "images": { "truth": "finale-2.webp" }, "narration": ["…"], "notes": ["記憶誤差的由來…"], "secrets": [{ "role": "A", "secret": "他的秘密", "night": "那天晚上做了什麼" }], "timeline": [{ "t": "17:35", "text": "…", "loc": "desk" }] }  // secrets 選填，一人一張；narration 給主持人看，沒做短片的劇本也會演給玩家看；loc 選填，目前畫面沒有用到，只用來檢查
}
```

`scripts/validate.js` 在啟動時驗證：角色數＝人數、恰好一名 killer、`deepOf`／`location`／`privateTo`／時間線 `loc` 參照存在、`kind` 合法、記憶（`memory`）只能用 `privateTo` 發給本人、`rows` 每列有 text、幕 id 連續、插畫是圖檔名、大家的秘密一人一張且兩段都有寫、結局短片的角色與地點存在。

物證內容只能有一個版本：`text`＋`head`／`rows`／`hand` 合起來才是一張卡的完整內容，不要在兩處重複寫同一件事。驗證失敗直接 throw（開發期就會發現）。

### 結局短片（`truth.film`，選填）

一個鏡頭一項，照順序自動播。每句字幕停留多久由字數決定，不用自己寫秒數。

```jsonc
{ "secret": true, "role": "A", "lines": ["…", "…"] }                      // 開頭：介紹一個人的秘密，不用寫時間和地點
{ "t": "17:35", "role": "C", "loc": "desk", "from": [56, 20], "victimAt": "desk", "fx": "hit", "lines": ["第一句", "最後一句"] }
{ "t": "18:40", "role": "A", "image": "finale-2.webp", "lines": ["…"] }   // 用整張插畫代替平面圖
{ "lineup": true, "lines": ["…", "…"] }                                   // 收尾：嫌疑人並排，最後一句時只剩兇手亮著
```

| 欄位 | 意思 |
|---|---|
| `t` | 時鐘顯示的時間，會從上一個鏡頭的時間跳過來 |
| `role` | 主角的角色 id，死者寫 `"victim"` |
| `image` | 選填，整張插畫。主體放左半邊：電腦版右側會疊上主角立繪。有寫就不用 `loc`、`from`、`victimAt` |
| `loc` | 事情發生的地點，要在平面圖上；有 `image` 時不用寫 |
| `from` | 選填，頭像從平面圖的哪裡走過來，`[x, y]` 百分比 |
| `victimAt` | 選填，死者頭像在哪個地點（要和 `loc` 同一張圖） |
| `fx` | 選填，**最後一句字幕出現時**的特效：`hit` 重擊、`blackout` 關燈、`drain` 失去顏色 |

兇手到收尾（`lineup`）才揭曉，前面的字幕不要寫出「兇手」是誰。

## 4. 狀態機

```
lobby ──start──▶ reading ──(全員讀完／房主)──▶ act[0] … act[N] ──▶ vote ──(全員投完／房主)──▶ reveal ──restart──▶ lobby
```

`reading` 的前端順序：序章（`prologue`）→ 序幕旁白（第 0 幕的 `narration`，公開資料 `script.opening`）→ 手冊。全員按「讀完了」進第 0 幕，不再念一次旁白：先公布第 0 幕的公開道具（劇本有寫才有），再輪流自我介紹。

每一幕依序經過下列步驟，劇本沒開的步驟自動跳過：

| step | 內容 | 結束條件 |
|---|---|---|
| `brief` | 幕旁白（TTS）＋本幕必說解鎖，玩家輪流口頭發言：每一幕（含序幕自我介紹）都由偵探先開場，其他人依角色順序 | 全員按「準備好了」或房主「下一步」 |
| `search` | 有搜證點的人翻卡、深入調查、公開卡片 | 時間到、全員準備或點數用完、房主 |
| `discuss` | 討論，倒數計時；房主可 +2 分鐘。劇本有偵探時畫面上叫「偵探問話」（最後一幕「最後問話」），由偵探點名問；沒有偵探叫「自由討論」。寫 `discuss: false` 的幕跳過 | 時間到、全員準備、房主 |
| `poll` | 階段投票（看風向） | 全員投完、時間到（60 秒）、房主 |

- 「全員」只算**在線的玩家**，有人斷線不會卡住。
- 計時：`game.endsAt`（毫秒時間戳），伺服器排 `setTimeout`，到點呼叫 `engine.advance`。
- 階段投票結果只公開**票數分布**，不公開誰投誰。
- 開始階段投票時播 2 秒過場、響提示音並震動；還沒投的人投票卡有紅框和「你還沒投」，手機底部有「去投票」。
- 第一幕起，`discuss` 開始時播過場，準備按鈕是「討論完了」。最後一幕的 `discuss` 在畫面上叫「最後討論」，準備按鈕是「可以指認了」，房主提前結束要先確認。
- 最終投票（`vote`）：每人 1 票、偵探 `voteWeight` 2 票，只能投 `suspect` 角色；可改票直到結束。得票最高者若是 killer → 好人勝；否則（含平票）→ 兇手勝。
- `reveal`：公開所有人的角色、最終票型、真相旁白、時間線、記憶誤差說明；勝方玩家 `players.score +1`。前端分段演出（每人自己往下點）：開票（只說誰被指認）→ 案發重演（結局短片，最後才揭曉兇手；沒做短片的劇本改放真相旁白）→ 真相大白（兇手與勝負、大家的秘密，案發過程、投票變化、記憶誤差預設收起來）。從投票直接進來才從開票播；重新整理停在上次的段落，沒紀錄就到真相大白。

## 5. 搜證規則

- 每幕開始時重置點數：`act.searchPoints + role.searchBonus`。
- 卡片可見性：
  - `act` 未到 → 不存在。
  - 已開放、尚未被翻 → 所有人看得到標題與地點（內容隱藏），被翻走後也看得到標題，所以標題不要寫出裡面是什麼。
  - 被翻開 → 只有翻開者看得到內容；其他人看到「已被某某取得」。
  - 翻開者按「公開」→ 全員看得到內容。不可撤回。
- 深入調查：在**自己持有或已公開**的母卡上花 1 點，取得 `deepOf` 指向它的子卡（子卡的 `act` 也要到）。
- 翻卡、深入各花 1 點；點數不夠或不是 `search` 步驟 → 拒絕。

## 6. 視圖（`sm:state`）

所有人都有：`phase`、`step`、`actIndex`、`endsAt`、`script`（公開目錄資料）、`seats`（玩家 id、暱稱、在線、準備）、`ready`、`narration`（目前幕旁白）、`actImage`（只有目前這一幕的主視覺檔名）、`clues`（依上表裁切）、`poll`（只有票數）、`hostId`、`catalog`（大廳用）。

只有本人有：`me.roleId`、`me.book`（手冊，必說只到目前幕）、`me.points`、`me.pointsMax`（本幕搜證點上限）、`me.myVote`。

斷線玩家：必說不由系統公開（只能本人口頭說）；輪到他時房主按「換下一位」即可，不會卡關。

`reveal` 時才有：`reveal.roles`（每人角色）、`reveal.votes`、`reveal.truth`（含插畫檔名 `images`、結局短片 `film`、大家的秘密 `secrets`）、`reveal.winner`。

觀戰者：只看公開資訊（`me` 為 null）。

### 主持人

房主可以在大廳選擇當主持人（`game.gmId`），不參加遊戲：

- 不佔座位、沒有角色、不能搜證或投票、不計分；「全員準備」「全員投完」都不等他。流程按鈕照房主身分使用。
- 所有人的視圖都有 `gmId`（誰是主持人是公開的）。只有主持人自己多一份 `gm`：每個角色的陣營與完整手冊（含之後幕次的必說）、所有線索的內容與去向、完整真相。
- 投票只給主持人看「投了沒」（`gm.roles[].voted`），不給投給誰，因為畫面上答應過玩家不公開。
- 大廳換房主 → 設定取消；遊戲中換房主 → 流程按鈕交給新房主，新房主不會拿到 `gm`。主持人斷線重連仍是主持人；主動離開後再進來只是觀戰者。
- 回大廳後設定保留（中途換過房主就取消）。
- 房間上限 8 人含主持人，所以 8 人本不能再加主持人。

## 7. 事件（Client → Server，前綴 `sm:`）

| 事件 | payload | 誰 | 說明 |
|---|---|---|---|
| `sync` | — | 任何人 | 索取視圖 |
| `select-script` | `{ scriptId }` | 房主，大廳 | 選劇本 |
| `host-gm` | `{ on }` | 房主，大廳 | 自己當／不當主持人 |
| `start` | — | 房主，大廳 | 人數必須等於劇本人數（主持人不算） |
| `ready` | `{ ready }` | 玩家 | 準備／取消準備 |
| `next` | — | 房主 | 強制進下一步 |
| `extend` | — | 房主 | `discuss`／`search` +120 秒 |
| `search` | `{ clueId }` | 玩家 | 翻卡 |
| `deep` | `{ clueId }` | 玩家 | 在母卡上深入調查 |
| `reveal-clue` | `{ clueId }` | 持有者 | 公開到桌上 |
| `poll` | `{ roleId }` | 玩家 | 階段投票 |
| `vote` | `{ roleId }` | 玩家 | 最終投票 |
| `restart` | — | 房主 | 回大廳（遊戲中＝中止） |

## 8. 前端

- 入口頁：`RoomEntry`（同其他遊戲）。
- 主持人畫面（`components/gm/`）：流程、全部線索（依幕次，標出在誰手上）、每個角色的進度與手冊、真相。真相預設蓋住，打開後角色清單才標出兇手，免得旁邊的玩家瞄到。
- 房間頁大廳：`RoomLobby`＋設定區放**劇本卡片**（封面、名稱、人數、時長、難度、標籤、簡介）；人數不符時 `startBlocker` 顯示「這本劇本需要 N 人，還差 M 人」。
- 遊戲中：上方「幕次／步驟／提示」卡片；手機的倒數與操作鈕固定在畫面底部（準備／我說完了＋房主「⋯」選單：延長、下一步、中止），電腦版浮在下方正中央。分頁上有提醒：要你動手（輪到發言、要投票、搜證點沒用完）亮紅點，新線索顯示數字，新一幕必說亮小點。下方分頁：
  - **劇情**：發言聚光燈（輪到別人：角色頭像＋發言中；輪到我：必說放大成提詞卡，並響提示音、手機震動）、這一幕發給我的記憶（剛換幕時攤開，開始公布道具後收成一行）、目前旁白、本幕我的必說、階段投票。
  - **手冊**：我的角色手冊（分段；可按段落 TTS 朗讀）。每段標題旁有「能不能說」標籤與一行註解：必說＝一定要說（用自己的話講）、你是誰＝身分可以說、你的秘密／建議＝不能說、你知道的事／記憶＝自己決定（兇手的記憶註解改為可以說謊）、能力／目標＝可以說（知道自己是兇手的人，目標＝不能說）、你要挖的・可以潑的髒水＝討論時用。定義在 `data/bookHints.js`，所有劇本共用。
  - **規則**：頂部列右上角 📖 按鈕開彈窗（同月夜村莊），內容為規則、共同背景、手冊標籤說明；大廳與觀戰也看得到。
  - **我的推理**（頂列鉛筆按鈕，玩家才有）：「推理板」＝嫌疑人 × 動機／時機／手段勾選表（空白→？→✓→✗）、釘線索、每人一句話；「筆記」＝自由文字。線索卡上也能直接釘。只能釘自己看得到內容的線索；不計分、不排名、不提示。全部只存在本機（`useSmBoard.js`、`SmNotes.vue`），不送伺服器。電腦版是可拖曳的浮動視窗，手機從底部滑出。
  - **搜證**：地圖＋編號圖釘、樓層與地點清單、卡片。圖釘標剩餘卡數，＋＝自己可以深入調查，打勾＝沒東西可查；搜證點用圓點表示。開始搜證時自動選第一個有卡可翻的地點。手機點圖釘從底部滑出卡片面板，電腦版列在地圖下方。沒有卡可翻也不能深入時顯示「這一幕能查的都查完了」，分頁紅點熄掉（`data/search.js`）。
  - **線索**：我想起來的事（記憶，和搜到的線索分開）＋我持有的卡＋公開的卡。
- TTS：`useScriptVoice`（同狼人殺作法：`speechSynthesis`，挑繁中語音；可開關、調音量）。步驟變成 `brief` 時自動朗讀該幕旁白；`reveal` 時朗讀真相。手冊朗讀只在本機。

## 9. 電腦玩家（單人測試用）

- 開關：`DEV_BOTS = SM_DEV_BOTS === '1' || NODE_ENV !== 'production'`（同狼人殺）。正式環境預設看不到。
- 大廳（同月夜村莊）：房主按「單人試玩（電腦補滿，立刻開始）」，或用「+1 位／補滿／移除」調整（事件 `sm:bots { count }`，count 為人數、`fill` 或 0）。電腦直接佔大廳座位、顯示在玩家區下方，暱稱「電腦 1、電腦 2…」，id `bot-<序號>`；換劇本或有人入座時超出空位的電腦會被拿掉。
- 電腦不算在「全員準備」裡（不會擋推進）；**投票要等電腦也投完**才自動結束。
- 電腦行為：搜證時翻一張還沒人拿的卡（不公開，線索沒有公開功能）；階段投票／最終投票隨機投給自己以外的嫌疑人。電腦不說話，必說也不由系統公開。
- 動作延遲：每個步驟排一次，約 0.8～3 秒；整合測試用 `SM_BOT_DELAY` 縮短。
