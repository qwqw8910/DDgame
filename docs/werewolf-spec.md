# 狼人殺(月夜村莊)— 評估與規劃文件

> 狀態:**Phase 1(系統部分)已實作(2026-12-01)**,圖片(Phase 2)待做,目前以 emoji 佔位。後端 `server/werewolf/`、前端 `vue-app/src/apps/werewolf/`,單元 26 項 + 整合 2 項測試通過;**尚未在真實瀏覽器 / 多人實測**。
> 類型:網頁版社交推理 / 陣營對抗(6–12 人,私人房間,邀請連結加入)
> 討論方式:沿用現有平台慣例——**語音由玩家自行處理(Discord / LINE)**,網頁負責流程、計時、夜晚行動、投票、結算
> 參考:[game-background.md](design/game-background.md)(山中別館背景與規則寫法)、[game-table-ui.md](design/game-table-ui.md)(滿版不捲動牌桌 UI)、[房間模組_規格文件.md](design/房間模組_規格文件.md)
> 暫名:**月夜村莊**(對外避免直接使用「狼人殺」商標式名稱,見第 11 章)

---

## 一、評估結論(先看這裡)

| 項目 | 結論 |
| --- | --- |
| 可行性 | **高**。房間、斷線重連、觀戰、踢人、房主轉移都已有 `server/room/`;血染鐘樓已驗證「夜晚喚醒 + 私人視圖 + 投票」的整套做法 |
| 最大風險 | 不是技術,是**夜晚的資訊洩漏**(誰的畫面在動、誰在關麥克風)與**即時計時器的穩定度**(見第 9 章) |
| 與血染鐘樓的關係 | 骨架相同(夜晚 → 白天、`buildView` 私人視圖、`randomDelay`、回放),但**狼人殺規則是固定的、沒有「說書人裁量」**,所以可以**完全由系統當法官**,不需要真人主持 |
| 建議做法 | **系統自動法官**(預設)。原桌遊要 1 位主持人,網頁版由伺服器取代,玩家全員都能玩;「真人法官模式」列為後續選配 |
| 預估工作量 | Phase 1(規則 + 功能,emoji 佔位)約 **8–10 個工作天**;Phase 2(圖片)約 1–2 天(含生圖、去背、轉檔、接圖) |
| 不改共用模組 | 只用現有 hooks(`canJoinAsPlayer`、`buildGameState`、`onPlayerJoined`、`onPlayerLeft` 等),**不動 `server/room/`** |

### 為什麼可以不需要主持人

| 桌遊主持人做的事 | 網頁版怎麼取代 |
| --- | --- |
| 喊「天黑請閉眼、狼人請睜眼」 | 夜晚依固定順序,輪到的角色畫面跳出行動面板,其他人看到一致的「入夜畫面」 |
| 記錄誰被刀、誰被救、誰被毒 | 伺服器結算夜晚,天亮時一次公布死訊 |
| 裁決毒藥 / 解藥 / 守衛衝突 | 規則寫死在 `gameLogic.js`(見 4.3 結算順序) |
| 計時、點票、宣布放逐 | 計時器 + 自動計票 |
| 判勝負 | 每次死亡後自動檢查 |

唯一需要「判斷力」的地方是**玩家發言品質**,那本來就是玩家之間的事,不需要主持人。

### 與山中別館相比的難度

| 面向 | 山中別館 | 月夜村莊 | 說明 |
| --- | --- | --- | --- |
| 局時長 | 約 10 分鐘 | 30–60 分鐘 | 斷線 / 離開的機率高,**重連補發要做紮實** |
| 階段數 | 5 個 | 約 8 個且循環多輪 | 狀態機要支援「夜 → 日」多輪 |
| 夜晚行動 | 無 | **核心機制** | 多角色依序行動 + 防時間差洩漏 |
| 計時 | 討論一次 | 每個階段、每位發言者都要計時 | 伺服器計時 + 前端同步 |
| 人數 | 3–6 | 6–12(後續到 18) | 牌桌 UI 要支援更多座位 |

---

## 二、遊戲背景(暫定)

月圓之夜,偏僻的村莊裡,有幾位村民其實是披著人皮的狼人。每到夜晚,狼人悄悄潛入,吃掉一位村民;白天,倖存的村民聚在廣場,靠發言與投票把可疑的人趕出村莊。

- 好人陣營:**村民 + 神職(預言家、女巫、獵人、守衛…)**,目標是放逐所有狼人。
- 狼人陣營:**狼人**,目標是讓好人死到滿足勝利條件。
- 沒有第三方陣營(MVP)。

視覺方向沿用山中別館的暗色調(深藍夜色 + 暗紅邊緣光),但場景換成**月夜森林村莊**,避免與山中別館的室內場景混淆。

---

## 三、核心設計重點

| 特色 | 說明 | 對網頁版的意義 |
| --- | --- | --- |
| 夜晚行動要「看起來都一樣」 | 真人桌遊靠主持人統一喊話,網頁必須讓所有人的畫面節奏一致 | 沒有角色的人、已死亡的神職,也要有**隨機延遲 + 假行動畫面**(見 5.3) |
| 狼人要能夜間討論 | 實體桌遊狼人用手勢;語音在夜晚要全員關麥 | 夜晚提供**狼人專屬文字頻道 + 擊殺目標標記**,其他人完全收不到 |
| 白天發言有順序 | 一人一人輪流講,有時間限制 | 網頁提供「目前發言者」高亮與每人計時器,語音仍在外部 |
| 投票是公開的 | 白天放逐票通常公開誰投誰 | 沿用 `VotingClock` 的做法,即時顯示投票箭頭(待確認:是否匿名) |
| 死者仍想參與 | 死人不能發言但想看戲 | 死者進入**觀戰視角**,預設只看公開資訊(防外洩),可由房主開啟「死者可看全部身份」 |
| 事後復盤 | 「原來你是狼!」的情緒高點 | 結算後**真相回放**:每晚誰刀誰、誰救誰、預言家查驗了誰、每輪票型 |

---

## 四、規則設計

### 4.1 人數與板子(Board)

6～12 人皆可開局,角色**依人數自動配置**,不開放自訂(降低平衡風險):

| 板子 | 人數 | 狼人 | 神職 | 平民 | 備註 |
| --- | --- | --- | --- | --- | --- |
| 新手局 | 6 人 | 2 | 預言家、女巫 | 2 | 最簡單,先驗證流程 |
| 入門局 | 7 人 | 2 | 預言家、女巫、獵人 | 2 | |
| 進階局 | 8 人 | 3 | 預言家、女巫、獵人 | 2 | |
| 標準局 | 9 人 | 3 | 預言家、女巫、獵人 | 2 + 搗亂者 1 | 經典 3 狼 3 民 3 神;其中 1 張平民換成搗亂者 |
| 豐富局 | 10 人 | 3 | 預言家、女巫、獵人、守衛 | 2 + 搗亂者 1 | |
| 熱鬧局 | 11 人 | 4 | 預言家、女巫、獵人、守衛 | 2 + 搗亂者 1 | |
| 完整局 | 12 人 | 4 | 預言家、女巫、獵人、守衛 | 3 + 搗亂者 1 | 經典 4 狼 4 民 4 神;其中 1 張平民換成搗亂者 |

- 人數不在 6～12 時,開始鈕鎖住並提示「需要 6～12 人才能開始」。
- 最少 6 人,`rooms.max_players` 上限 12。
- 配置定義於 `server/werewolf/logic/rules.js` 的 `BOARDS`,前端 `data/constants.js` 有一份同步副本(僅供大廳說明)。

### 4.2 角色一覽

| 角色 | 陣營 | 能力 | 階段 |
| --- | --- | --- | --- |
| 平民 | 好人 | 無特殊能力,靠發言與投票 | Phase 1 |
| 狼人 | 狼人 | 夜晚與同伴共同選一人擊殺;可自刀、可空刀(待確認) | Phase 1 |
| 預言家 | 好人(神) | 每晚查驗一人,得知「好人 / 狼人」 | Phase 1 |
| 女巫 | 好人(神) | 一瓶解藥(救當晚被刀者)+ 一瓶毒藥(毒殺任一人);同一晚只能用一瓶 | Phase 1 |
| 獵人 | 好人(神) | 被放逐或被狼人殺死時可開槍帶走一人;**被毒殺不能開槍** | Phase 1 |
| 守衛 | 好人(神) | 每晚守護一人使其免於狼刀;**不能連續兩晚守同一人** | Phase 1 |
| 搗亂者 | 好人(非神) | 發牌階段指定一名玩家,並自己輸入一句台詞(20 字內);對方每次發言畫面會顯示「請自然說出:○○○」,**整局有效,搗亂者死亡(被殺 / 放逐 / 離開)即消失**。不影響勝負;發言用語音,是否說到、有沒有被發現由玩家自行判斷。9 人以上才有,屠邊時算在平民邊 | Phase 2 |
| 白痴 | 好人(神) | 被放逐時翻牌免死,但此後失去投票權 | Phase 3 |
| 狼王 | 狼人 | 被放逐時可開槍帶走一人 | Phase 3 |
| 白狼王 | 狼人 | 白天可自爆並帶走一人 | Phase 3 |
| 丘比特 / 盜賊 | — | 牽扯第三方,影響勝負判定 | 不做 |

### 4.3 夜晚結算順序(固定,伺服器強制)

夜晚行動順序(依序喚醒):**守衛 → 狼人 → 女巫 → 預言家**。結算在最後一位行動完成後**一次進行**:

1. 狼人擊殺目標 T。
2. 守衛守護 G:若 T = G → 刀無效。
3. 女巫解藥救 S:若 T = S → 刀無效。
4. **同守同救**:若 T 同時被守衛守護與女巫解藥救,**視為死亡**(奶穿,標準規則)。
5. 女巫毒藥毒 P:P 死亡(不受守衛保護;被毒者**不能**開槍)。
6. 預言家查驗結果只回給預言家本人,與死亡結算無關。
7. 天亮公布:今晚死亡名單(不公布死因,只公布誰死)。

### 4.4 白天流程

1. **公布死訊**。第一夜死亡者可留遺言(待確認),之後的夜晚死亡者不留遺言(可由房主設定)。
2. **輪流發言**:依座位號順序,每人固定秒數(預設 90 秒,房主可調 30–180);系統高亮發言者並倒數,時間到自動跳下一位。每位發言者可「提早結束」。語音在外部。
3. **投票放逐**:全員同時投票(可棄票),每人 1 票,**公開誰投誰**(待確認),得票最高者出局。
4. **平票**:同票者進入「PK 發言」(各 60 秒)→ 其他人再投一次 → 仍平票則**無人出局**,直接入夜。
5. **放逐後遺言**(被放逐者 60 秒)→ 若為獵人則開槍 → 入夜。
6. 每次死亡後立即檢查勝負。

### 4.5 勝負判定(預設:屠邊)

| 結果 | 條件 |
| --- | --- |
| 好人勝 | 所有狼人出局 |
| 狼人勝 | **所有神職出局** 或 **所有平民出局**(屠邊) |

- 可由房主在大廳切換為「屠城」(狼人需殺光所有好人)。**預設:6 人局屠城、7 人以上屠邊**(已確認)。
- 白天投票**公開誰投誰**(已確認)。
- 6 人新手局沒有獵人 / 守衛,神職只有 2 人;屠邊在小局偏向狼人,**需實測平衡**(見第 12 章驗證項目)。

### 4.6 常見爭議規則的暫定值(集中於 `logic/rules.js` 可改)

| # | 問題 | 暫定值 |
| --- | --- | --- |
| 1 | 女巫能否自救 | **僅首夜可自救**(標準規則) |
| 2 | 守衛能否守自己 | 可以,但不可連續兩晚守同一人 |
| 3 | 狼人是否可空刀 / 自刀 | 可空刀、可自刀(自刀不算違規) |
| 4 | 狼人意見不一致 | 以**多數決**,平票則**隨機取一個被提名者**;全員未提名 = 空刀 |
| 5 | 預言家查驗結果 | 只顯示「好人 / 狼人」,不顯示具體角色 |
| 6 | 警長 / 警徽流 | **Phase 1 不做**(複雜度高,先驗證主流程),Phase 3 評估 |
| 7 | 狼人自爆 | Phase 1 不做;Phase 3 與白狼王一起處理 |
| 8 | 遺言 | 第一夜死亡者可留遺言;被放逐者必有遺言 |
| 9 | 玩家逾時未行動 | 夜晚逾時 = 該角色**放棄行動**(狼人逾時 = 空刀);白天逾時投票 = 棄票 |
| 10 | 死者能看到什麼 | 預設只看公開資訊;房主可開「死者看全部身份」(Discord 語音洩漏風險高,預設關) |

---

## 五、遊戲流程與資訊安全

### 5.1 階段狀態機

```
lobby(大廳選板子、設定計時)
  → dealing(發牌 + 各自看身份,45 秒確認)
  → night(夜晚,多步驟)
  → dawn(天亮公布死訊;必要時遺言 / 獵人開槍)
  → day-speak(輪流發言)
  → day-vote(投票)
  → [day-pk(平票 PK 發言)→ day-vote 再一次]
  → exile(公布放逐、遺言、獵人開槍)
  → (勝負未分)→ night … 循環
  → finished(結算 + 真相回放)
```

每個階段的截止時間都存在伺服器狀態的 `phaseEndsAt`,前端用「伺服器時間差」顯示倒數,不自己計時(避免分頁休眠失準)。

### 5.2 夜晚步驟

夜晚是一串**固定長度的步驟**:`guard → wolves → witch → seer`。每一步:

1. 伺服器推送狀態:**所有人**拿到同樣的回合資訊(`night.step` / `night.steps`),畫面像法官喊話一樣顯示「現在是女巫回合」與整晚順序。順序固定、只看板子,角色已出局的回合照樣顯示並空等,因此不洩漏誰是什麼身份。
2. 持有該角色且存活的玩家:畫面彈出行動面板,有 `nightStepSeconds`(預設 15 秒;狼人步驟再加 10 秒)選擇目標。
3. 其他所有人(含已死神職、本局根本沒有此角色):畫面維持入夜畫面。
4. 該步驟結束(玩家送出,或逾時)後,**伺服器補足延遲**到步驟的最短時長(`NIGHT_STEP_MIN_MS`,含隨機抖動 ±1.5 秒),才進入下一步。

### 5.3 防洩漏設計(核心)

| 洩漏途徑 | 對策 |
| --- | --- |
| **時間差**:有人行動很快、有人很慢,旁人從「這步多久結束」推測誰有該角色 | 每一步**固定時長**(+0~1.5 秒隨機抖動),不因行動完成而提早結束;角色死亡時伺服器同樣空等 |
| **畫面差異**:行動面板出現與否 | 面板只出現在自己的螢幕;其他人在該步驟看到**統一的入夜畫面**。夜晚死因(狼刀 / 毒殺)結算前不公布,只公布「昨夜出局」 |
| **網路封包** | 沿用 `buildView(game, playerId)`:未公開身份永不傳給他人;狼人只收到「狼同伴名單」 |
| **語音洩漏** | 夜晚 UI 以大字提示「請關閉麥克風」;死者預設不見他人身份(見 4.6 #10) |
| **預言家結果** | 只推給預言家本人,且僅「好人 / 狼人」 |
| **重連 / 重新整理** | 補發的是該玩家**目前合法可見**的視圖,不補發已過去的私人事件(例如預言家上一晚查驗結果,放入該玩家的 `myHistory` 欄位,而不是重播通知) |
| **觀戰者 / 死者** | 只收公開事件;死者若開啟「看全部」才收完整身份表 |

### 5.4 發牌階段

> 搗亂者(9 人以上):發牌階段多 30 秒,左邊點選一個座位 + 輸入台詞後才算「我知道了」;逾時沒寫由系統隨機補人選與台詞。對象與台詞只有搗亂者自己和被指定者看得到(被指定者不知道是誰指定),結算後在真相回放公開。

- 全員同時看到自己的身份牌(牌背 → 按住翻開,沿用山中別館「按住顯示、放開蓋回」的防窺)。
- 狼人在此階段**同時**得知同伴名單。
- 45 秒後(或全員按「我知道了 / 我看懂了」)進入第一夜。
- **我的任務卡**(`MissionCard.vue`,給沒玩過的人):顯示角色、陣營、怎麼贏(依屠邊 / 屠城)、晚上做什麼、白天做什麼、注意事項、已知同伴。發牌時由「打開我的任務卡」開啟,整局可從身份區「我要怎麼玩？」重看;換階段、輪到自己行動 / 發言、或分頁切到背景時自動蓋回。
- 防洩漏:每個角色的欄位數、按鈕位置與文字長度相近;搗亂者因要回操作區寫台詞,任務卡上沒有確認鈕。文案在 `data/constants.js` 的 `ROLE_GUIDE`。

### 5.5 局中節奏與互動優化(已實作 2026-12-01,未經真人實測)

> 來源:實測前的體驗檢討。網頁版 30–60 分鐘最大的殺手是「等待感」:夜晚等別人行動、白天等別人講完、死後等整局結束。以下皆為**不改規則**的體驗層功能。

| # | 項目 | 做法 | 防洩漏注意 |
| --- | --- | --- | --- |
| 1 | **夜晚縮時** | 單步預設由 25 秒降到 15–18 秒,狼人討論步驟 25–30 秒,整晚約 75 秒內;仍是**固定步驟時長**(沿用 5.3) | 所有步驟時長對全員一致,不因角色存在與否改變 |
| 2 | **夜間預測小遊戲** | 夜晚等待畫面讓**沒有行動(或已行動完)的人**點選「猜猜今晚誰會出局」(僅娛樂統計,不影響遊戲);天亮後依死訊計分,結算回放公布「全場最神算子」 | **有角色者在自己行動前後也看到同一個預測 UI**(行動面板與預測並存或切換,但外觀節奏一致);預測資料只存伺服器、不廣播,死者也可參加以提升參與感。順便讓所有人的操作都在動,掩蓋真正有技能者的行為 |
| 3 | **入夜緩衝倒數** | 進入夜晚前先播 3 秒倒數提示音(「請準備關麥」),再入夜 | 全員同步;讓語音裡還在補話的人有時間關麥 |
| 4 | **過麥(Pass)回饋** | 按「結束發言」或逾時換人時播放交棒音效(木魚 / 鈴聲),下一位座位與畫面邊緣閃爍;可選 Web Notification 提醒切到別的分頁的玩家 | 只在白天,不涉及隱藏資訊;通知需使用者主動授權,預設關 |
| 6 | **快速陣營標記(Quick Tags)** | 取代純打字的備忘錄:點其他玩家的座位,除了投票外多一排**僅自己可見**的貼紙(🔍 預言家、🧪 女巫、🐺 疑狼、👍 偏良、❓ 未知,可再加 🛡 守衛、🏹 獵人);貼紙顯示在該座位角落,每座位最多 2 張,再點一次取消。聽發言時點兩下就能記下「3 號跳預言家、7 號踩 3 號」,投票時一目了然。原備忘錄抽屜保留給自由文字 | **純前端、存瀏覽器**(localStorage,依房號 + 局數),**不送伺服器、不廣播**,不產生任何封包差異;換局自動清空。死者與觀戰者也可使用 |
| 5 | **搗亂者表態** | 輪到被指定者發言時,搗亂者的畫面出現「😊 滿意 / 😈 不滿意」。按下後**全場公告**:滿意 →「搗亂者很滿意」;不滿意 →「搗亂者希望你死去」(顯示 4.5 秒,換人即消失)。每個發言回合只能表一次態,公告不可撤回。結算回放顯示表態次數與「成功整蠱」。純娛樂,不影響勝負 | 公告**不透露搗亂者是誰**,但全場會知道目前發言者就是被指定者(設計上的取捨,見實作要點);只有搗亂者自己的 `buildView` 有表態鈕與統計;搗亂者出局後任務失效,不能再表態 |

**實作要點**

- 預測:新增 `ww:guess`(`{ target | null }`),每晚一筆,僅在 `night` 階段接受;`buildView` 只回給本人自己的猜測;結算時計入 `replay.guessStats`。
- 倒數與過麥音效沿用 `useWwSound.js`,不新增音檔;**音效仍不得有角色專屬音**(見「音效與轉場」)。
- 搗亂者表態:新增 `ww:prank-verdict`(`{ verdict: 'happy'|'unhappy' }`),僅在 `speak` / `pk` 且輪到被指定者時接受;公告放在公開視圖 `prankNotice`(只含結論與對象,不含搗亂者 id),資料進回放;不影響勝負與任何規則。
- 驗收:單元測試確認「有 / 無角色者在每個夜晚步驟收到的事件序列與時序相同」(含新增的預測事件)。

---

## 六、UI 設計(對照 [game-table-ui.md](design/game-table-ui.md))

### 6.1 設計原則

沿用山中別館牌桌 UI 的原則,並針對狼人殺調整:

- **遊戲中的畫面「滿版、不捲動」**:根容器 `h-[100dvh] w-full overflow-hidden`,內層 `flex-col` 且 `min-h-0`,加 `env(safe-area-inset-*)`。
- **座位是主角**:盤面每格是一位玩家(不是地點);座位順序所有人一致(依入座順序,不旋轉),自己的座位以邊框強調。
- **晝夜主題切換**:白天使用暖色調、夜晚使用深藍色調 + 暗紅邊緣光,切換時有 0.6 秒轉場(`<Transition>` 的 class 放哪裡,規範見 [STRUCTURE.md](STRUCTURE.md))。
- **樣式規範**:優先用 Tailwind 4,動畫與複雜選擇器才用 `<style scoped>`(見 [STRUCTURE.md](STRUCTURE.md));內容文字最小 16px(見 [房間系統_統一規範.md](design/房間系統_統一規範.md) 第十章);可點元素最小 44×44px。
- **自己的操作區**固定在桌機右側 / 手機底部,內容多時僅此區內部捲動。

### 6.2 桌機 / 橫向(寬 ≥ 1024px)

```
┌───────────────────────────────────────────────────────────────────────┐
│ 頂欄:[☀️ 第2天 · 輪流發言]  [⏱ 01:12]  存活 9/12  [房主⚙]  [📝備忘]     │
├────────────────────────────────────────────┬──────────────────────────┤
│  座位盤面(4×3,flex-1,吃滿剩餘空間)          │  我的操作區                │
│ ┌──────┬──────┬──────┬──────┐              │  (寬 clamp 320–400px)    │
│ │ 1 號 │ 2 號 │ 3 號 │ 4 號 │              │                          │
│ │ 小明 │ 小華 │ 阿德 │ 小美 │              │  · 我的身份牌(按住看)    │
│ ├──────┼──────┼──────┼──────┤              │  · 當前階段說明           │
│ │ 5 號 │ 6 號 │ 7 號 │ 8 號 │              │  · 行動 / 投票按鈕        │
│ │ ···  │ ···  │ ···  │ ···  │              │  · 狼人:夜間文字頻道      │
│ ├──────┼──────┼──────┼──────┤              │  · 預言家:查驗紀錄        │
│ │ 9 號 │10 號 │11 號 │12 號 │              │                          │
│ └──────┴──────┴──────┴──────┘              │  (內容多時僅此區捲動)     │
└────────────────────────────────────────────┴──────────────────────────┘
```

### 6.3 手機直式(寬 < 640px)

```
┌──────────────────────────┐
│ ☀️ 第2天·發言  ⏱01:12  ⋯ │  ← 單行頂欄,細節收進 ⋯
├──────────────────────────┤
│ ┌────┬────┬────┬────┐    │
│ │ 1  │ 2  │ 3  │ 4  │    │  ← 盤面約 40–45dvh
│ ├────┼────┼────┼────┤    │     欄數 / 列數依人數
│ │ 5  │ 6  │ 7  │ 8  │    │     (圖為 10～12 人的 4 欄)
│ ├────┼────┼────┼────┤    │
│ │ 9  │ 10 │ 11 │ 12 │    │
│ └────┴────┴────┴────┘    │
├──────────────────────────┤
│ 我的操作區(底部面板)      │  ← 約 40–45dvh,內部可捲動
│ [身份牌] [行動按鈕]        │
└──────────────────────────┘
```

- 欄數 / 列數依人數:**6 人 3×2、7～9 人 3×3、10～12 人 4×3**(手機同),格子大小用 container query 縮放(沿用山中別館三種尺寸:完整 / 精簡 / 極簡)。
- 備忘錄 📝 沿用山中別館的浮動抽屜(僅自己可見,存瀏覽器)。手機上另以「快速陣營標記」為主要記錄方式(見 5.5 #6),點座位後在操作區底部彈出貼紙列,按鈕不小於 44×44px。

### 6.4 單一座位 `WolfSeat`

| 元素 | 說明 |
| --- | --- |
| 座位號 | 大字置中(Discord 語音喊「我是 3 號」最常用) |
| 暱稱 | 底部 |
| 頭像區 | Phase 1:號碼 + emoji;Phase 2:村民剪影頭像(見 10.6) |
| 狀態徽章 | 發言中(金色脈動邊框)、已投票、死亡(灰階 + 💀 墓碑)、離線、(Phase 3)警長 |
| 自訂貼紙 | 座位角落顯示自己貼的快速陣營標記(僅本機可見,見 5.5 #6);極簡尺寸只顯示第一張 |
| 投票箭頭 | 投票階段顯示「誰投誰」的 SVG 箭頭(桌機);手機改為格子角標顯示得票數 |
| 死者角色牌 | **結算前只對有權限者顯示**(見 6.5) |

### 6.5 每個人看到的差異

| 項目 | 自己 | 其他玩家 | 死者 / 觀戰者 |
| --- | --- | --- | --- |
| 身份牌 | 按住可看 | 一律牌背 | 牌背(預設);房主開「看全部」則可見 |
| 狼人同伴 | 狼人可見彼此 | 非狼人不可見 | 同上 |
| 夜晚行動 | 輪到我才有面板 | 看到統一占位畫面 | 看到統一占位畫面 |
| 預言家查驗 | 只有預言家看得到結果 | — | — |
| 死訊 | 全員公布(只公布誰死) | 同左 | 同左 |
| 投票明細 | 公開(待確認) | 同左 | 同左 |
| 死者身份 | 結算前**不公開**(待確認:放逐後是否翻牌) | — | — |

### 6.6 各階段畫面

| 階段 | 畫面重點 |
| --- | --- |
| 大廳 | 玩家清單、依人數自動顯示板子配置、勝負模式與計時設定、房主「開始」;沿用 `MountainLodgeLobbyPage` 結構 |
| 發牌 | 全螢幕牌背,「按住翻牌」;狼人看到同伴名單 |
| 夜晚 | 全場暗色 + 月亮動畫;大字「天黑請閉眼 · 請關閉麥克風」;輪到的角色底部面板彈出(選目標座位);**其他人看到的占位畫面與有行動者視覺節奏一致** |
| 狼人夜晚 | 操作區顯示狼同伴暱稱、點座位提名擊殺(顯示「幾票提名誰」);文字聊天頻道需房主在大廳開啟「狼人夜晚可以打字溝通」(預設關閉,照傳統玩法) |
| 天亮 | 轉場為白天;死訊大字公布(「昨夜,3 號、8 號出局」),無人死亡則「平安夜」 |
| 輪流發言 | 當前發言者座位金框脈動 + 倒數;操作區顯示「輪到你了 / 還有 N 人」與「結束發言」 |
| 投票 | 點座位投票(或棄票),確認後蓋章;他人顯示「已投 / 未投」;開票後顯示票型箭頭 |
| 放逐 | 被放逐者座位轉灰,遺言倒數;獵人面板彈出「請選擇開槍對象」 |
| 結算 | 勝負橫幅(覆蓋盤面上方不推擠盤面)、全員身份翻牌、進入真相回放 |

**音效與轉場(已實作)**

- **音效系統** `useWwSound.js`(音色在 `data/sounds.js`,合成引擎是共用的 `createSoundscape.js`):Web Audio 即時合成,不需音檔。音效與環境音各自開關 + 音量,偏好存 localStorage(`ww-sound`);標題列 🔊 按鈕開啟面板。分頁在背景時自動暫停。
- **環境音**:夜晚(發牌、夜晚)= 風 + 蟲鳴;白天 = 微風 + 鳥鳴;大廳與結算停止。
- **音效**:發牌翻牌、入夜狼嚎、天亮鈴聲、投票開始、放逐鐘聲、獵人開槍、輪到我發言、搗亂者任務提示、倒數最後 5 秒滴答、點選座位、勝利 / 失敗。
- **不洩漏資訊原則**:夜晚只依「階段」出聲,**沒有角色專屬音**,滴答聲所有人同步,避免從聲音猜出誰有能力。
- **眼皮轉場** `WolfEyelids.vue`:日夜交替時闔眼並顯示「天黑請閉眼 / 天亮了」再睜開;開局發牌、結算、回大廳不播。
- **動畫**:身份牌翻面用翻牌動畫、結算橫幅與搗亂者任務提示用彈出動畫;`prefers-reduced-motion` 一律關閉。
- **效能**:倒數取整到秒,整頁每秒只重繪一次。

### 6.7 真相回放(`WolfReplay`)

全螢幕面板,內部捲動。依夜 / 日分組列出:

- 每晚:狼人刀誰、守衛守誰、女巫救 / 毒誰、預言家查驗誰與結果、最終死亡名單與死因
- 每日:發言順序、票型(誰投誰)、放逐結果、獵人開槍
- 最後:全員身份一覽與勝負原因

這是整局唯一全員可看見所有隱藏資訊的時刻。

---

## 七、技術架構(沿用房間模組,對照山中別館)

### 7.1 基本設定

| 項目 | 值 |
| --- | --- |
| App slug | `werewolf`(前端 `vue-app/src/apps/werewolf/`,後端 `server/werewolf/`) |
| Socket namespace | `/werewolf` |
| 遊戲事件前綴 | `ww:*` |
| 路由 | `/werewolf`(大廳)、`/werewolf/room`(房間) |
| Supabase | 沿用 `rooms` / `players`,`app_id = 'werewolf'`,`players.score` = 累計勝場;牌桌狀態在記憶體,變動時存進共用的 `game_snapshots`,server 重啟後接回同一局(`server/lib/gameSnapshots.js`) |
| 分享連結 | `#/werewolf?room=XXXXXX` |
| 人數 | `rooms.max_players` 6–12 |
| Portal 登記 | `apps/portal/data/tools.js` 新增 `werewolf`,初期 `status: 'beta'` |

### 7.2 後端結構

```
server/werewolf/
├── index.js         ← namespace /werewolf,registerRoomHandlers + ww:* 事件 + 計時器排程
├── gameLogic.js     ← 彙整 logic/ 的對外 API(純函式)
├── logic/           ← 狀態機、板子、夜晚結算、投票計算、勝負判定、buildView,一個主題一個檔
└── (config 常數集中於 logic/rules.js,如 NIGHT_STEP_SECONDS、SPEAK_SECONDS、BOARDS)
server/tests/
├── unit/werewolf/gameLogic.test.js       ← 夜晚結算(奶穿、毒殺不能開槍、守衛連守)、勝負、平票、buildView 不洩漏
└── integration/werewolf.test.js          ← socket 整合:加入、發牌、夜晚一輪、重連補發
```

### 7.3 Socket 事件(草案)

| 方向 | 事件 | 說明 |
| --- | --- | --- |
| C→S | `ww:start` | 房主開始(板子由伺服器依人數決定) |
| S→C | `ww:state` | 公開狀態 + 該玩家的私人視圖(`buildView`);夜晚回合 `night.step` / `night.steps` 也在公開狀態內,沒有獨立的步驟事件 |
| C→S | `ww:confirm-role` | 看完身份牌 |
| C→S | `ww:night-act` | 行動(`{ target }`,伺服器驗證是否持有角色 + 存活 + 規則) |
| C→S | `ww:wolf-chat` / `ww:wolf-mark` | 狼人頻道文字 / 提名擊殺目標 |
| C→S | `ww:guess` | 夜間預測 `{ target | null }`;只回給本人,不廣播 |
| C→S | `ww:prank-verdict` | 搗亂者表態 `{ verdict: 'happy'|'unhappy' }`;全場公告(推給所有人) |
| S→C | `ww:dawn` | 公布死訊 |
| C→S | `ww:speak-end` | 提早結束發言 |
| C→S | `ww:vote` | 白天投票(`{ target | null }`) |
| C→S | `ww:hunter-shoot` | 獵人開槍 |
| S→C | `ww:finished` | 結算 + 真相回放資料 |
| C→S | `ww:look` | 角色外觀 `{ animal, color }`(3D 營火用):只在大廳、觀戰者不能送;白名單驗證,撞到別人的組合時後到的人自動換顏色;存在 `game.looks`(以 playerId 為 key,回大廳後保留),併入 `buildView` 的 `seats[].look` 與 `looks` |
| C→S | `ww:head` `ww:emote` `ww:throw` `ww:fuel` `ww:ghost-chat` | 3D 營火互動（轉頭只送「我在看哪個座位」、動作、丟東西、添柴、幽靈頻道）。**不存狀態、不走 `ww:state`**，伺服器依 `interactionAudience` 算收件人，對每個收件 socket 個別送 `ww:ix`；冷卻（head 每秒 4 次、emote 2 秒、throw 每人 5 秒＋同目標 2 秒、fuel 10 秒）由後端記時間。規則見 [werewolf-3d-plan.md](werewolf-3d-plan.md) 4.4，實作在 `server/werewolf/interactions.js` |
| C→S | `ww:again` | 回大廳再來一局 |

所有行動由**伺服器驗證身份與階段**,前端只傳意圖;事件名稱沿用 `room:*` 常數,不自創房間事件。

### 7.4 使用的房間 hooks

| Hook | 作法 |
| --- | --- |
| `minPlayers` | 6 |
| `canJoinAsPlayer` | 只有 `lobby` / `finished` 為 true;遊戲中新加入者變觀戰者 |
| `spectatorCanUpgrade` | `finished` 時為 true |
| `buildGameState` / `onPlayerJoined` | 重連補發該玩家私人視圖與目前階段倒數 |
| `onPlayerLeft` | `disconnect`:座位保留,逾時行動視為放棄;`leave` / `kick`:該座位視同「出局(離開)」,檢查勝負,**不中止整局**(一局很長,中止代價大) |

### 7.5 前端結構

```
vue-app/src/apps/werewolf/
├── pages/
│   ├── WerewolfLobbyPage.vue
│   └── WerewolfRoomPage.vue         ← 依階段切換:大廳 / 牌桌 / 結算
├── components/
│   ├── WolfSeat.vue                 ← 單一座位(三種尺寸)
│   ├── WolfBoard.vue                ← 座位盤面(格線 + 投票箭頭層)
│   ├── RoleCard.vue                 ← 身份牌(牌背 / 按住翻開)
│   ├── NightPanel.vue               ← 夜晚行動面板(含假面板)
│   ├── WolfChat.vue                 ← 狼人夜晚頻道
│   ├── SpeakTimer.vue               ← 發言者倒數
│   ├── VotePanel.vue                ← 投票 / 開票
│   ├── DawnModal.vue                ← 死訊公布
│   ├── WolfReplay.vue               ← 真相回放
│   └── WolfGuideModal.vue           ← 規則說明
├── composables/useWerewolf.js       ← 對照 useMountainLodge.js
└── data/
    ├── constants.js                 ← 角色、板子、階段名稱(對照 mountain-lodge/data/constants.js)
    └── assets.js                    ← 視覺素材唯一登記處(見 6 / 10 章)
```

- 圖片素材採血染鐘樓的 `assets.js` 做法:**元件不直接寫 emoji 或圖片路徑**,一律由 `assets.js` 取得,`img` 為 `null` 時自動退回 emoji。這樣 **Phase 1 可以先用 emoji 跑完全流程,Phase 2 放圖後只需改 `assets.js`**。
- 要沿用血染鐘樓或山中別館的程式(`randomDelay`、`seededRng`、`useSound`、`ReplayTimeline` 等):依 [STRUCTURE.md](STRUCTURE.md)「禁止跨 App import」,若 2 個以上 App 使用 → 抽到 `shared/`,但這屬於「Ask First」,**開工前需確認**;預設做法是複製精簡版到 werewolf 內。

### 7.6 測試用機器人

沿用血染鐘樓的 `DEV_BOTS` 模式:單人開房可補滿 bot,bot 夜晚隨機行動、白天隨機投票,方便單人驗證整套流程。**上線前必須關閉**(對照山中別館 `SOLO_TEST` 的 TODO 註記)。

---

## 八、功能分期

| 階段 | 範圍 | 驗收重點 |
| --- | --- | --- |
| **Phase 1(核心)** | 6～12 人自動配置板子;平民、狼人、預言家、女巫、獵人、守衛;夜晚 + 白天完整循環;發言計時;投票 + PK;勝負判定;真相回放;斷線重連、觀戰;**全部使用 emoji 佔位** | 3 組朋友實測能完整玩完一局 |
| **Phase 2(圖片)** | 角色牌、牌背、晝夜背景、功能圖示、結算橫幅(**提示詞見第十章**);`assets.js` 切換為真圖;音效與環境音(實作見 5.x 末「音效與轉場」,Web Audio 即時合成、無音檔) | 視覺風格統一,頁面載入不超過 +2MB |
| **Phase 3(擴充)** | 白痴、狼王、白狼王;警長 / 警徽;狼人自爆;自訂板子、人數擴充到 18 人;「真人法官」選配模式;「暗夜對決」第二套板子(**見第十四章**,含白狼王 / 恐怖份子) | 依 Phase 1–2 回饋決定取捨 |

### Not Doing(以及原因)

- 內建語音 / 白天聊天:沿用平台慣例,語音外部處理(夜間狼人文字頻道是唯一例外,改為房主設定、預設關閉,2026-12-09)。
- 公開配對大廳、排名:先驗證朋友局。
- AI 玩家(發言型):說話品質難保證;`DEV_BOTS` 僅限測試。
- 第三方陣營(丘比特、盜賊、情侶):判定與資訊流複雜,等核心穩定後再評估。
- 帳號系統:暱稱 + 房間連結即可。

---

## 九、風險與對策

| 風險 | 說明 | 對策 |
| --- | --- | --- |
| 夜晚計時器穩定度 | 計時器在伺服器端,Render 免費方案可能休眠或重啟 | 階段截止時間存狀態;重啟後接回同一局,這一步至少再留 30 秒;大廳提示「長局請保持分頁開啟」;`keepalive.yml` 已存在 |
| 局長與離開率 | 30–60 分鐘,玩家可能中途離開 | 離開不中止局;座位轉「離開 = 出局」;房主可選「由 bot 代打」(Phase 3) |
| 時間差洩漏 | 見 5.3 | 固定步驟時長 + 假面板 + 隨機抖動;單元測試驗證「有 / 無角色者收到的事件序列相同」 |
| 平衡性 | 6 人屠邊偏向狼人;無警長時好人資訊偏少 | 提供「屠城 / 屠邊」開關;Phase 1 蒐集勝率,Phase 3 再調板子 |
| 對 Discord 的依賴 | 玩家語音自理,死者可能在語音洩漏 | 死者預設不見身份;大廳文案明確寫「死者請保持安靜 / 不得透露」 |
| 商標與版權 | 「狼人殺」為通用玩法名稱,但部分平台名稱已被註冊 | 暫名「月夜村莊」;美術全部原創生成,不仿特定商業卡牌(見 11 章) |
| 字體 | 平台強制最小 16px | 座位格極簡尺寸以「號碼為主」,暱稱用 tooltip / 點開顯示 |

---

## 十、圖片素材與生圖提示詞(第二階段)

> 此章為 **Phase 2** 內容。Phase 1 完成並實測流程順暢後,再依本章請 Claude 控制 GPT Image 2 逐項生圖,並自動切圖、去背、轉 WebP、放進 `vue-app/public/werewolf/`、更新 `assets.js`。
> 做法沿用 [same-word-image-prompts.md](same-word-image-prompts.md):**小圖用 3×3 拼圖一次生成再切開;大圖(角色牌、背景)單張生成。**

### 10.1 美術風格(對齊山中別館)

山中別館現有素材的風格:**暗色繪畫質感、無臉剪影、暗紅邊緣光、版畫紋理的月夜森林**(見 `public/mountain-lodge/roles/killer.webp`、`bg/lobby-banner.webp`)。月夜村莊延續同一語言,但場景換成「中世紀歐洲山村 + 滿月 + 森林」,讓兩款遊戲放在同一個入口時看起來是同一個家族。

| 項目 | 規格 |
| --- | --- |
| 主色 | 深夜藍 `#0F1B2D`、墨黑 `#0B0F17`、月光銀白 `#E8ECF2` |
| 強調色 | 血紅 `#B3202A`(狼人 / 危險)、燈火琥珀 `#F2A93B`(村民 / 白天溫暖) |
| 質感 | 厚塗繪畫筆觸 + 輕微版畫顆粒,不要過度寫實 |
| 光線 | 暗背景 + 單一方向邊緣光(紅或琥珀),角色正面朝前 |
| 人物 | 盡量剪影化 / 臉部在陰影中(與殺人魔牌一致),避免寫實人臉,降低生圖不一致與版權風險 |
| 禁止 | 文字、數字、浮水印、商標、血腥肢解;不模仿任何現有商業狼人殺卡牌 |

### 10.2 共用前綴(每次都貼在提示詞最前面)

```
Dark painterly illustration with subtle woodblock-print grain texture, moody moonlit
medieval European village atmosphere, limited palette of deep night blue (#0F1B2D),
ink black (#0B0F17), moonlight silver (#E8ECF2), accented with blood crimson (#B3202A)
and warm lantern amber (#F2A93B). Strong single-direction rim light, faces in shadow,
faceless silhouette style, brush-stroke texture, cinematic but not photorealistic.
No text, no letters, no numbers, no watermark, no logo, no gore.
```

### 10.3 背景處理(小圖拼圖專用,二擇一)

**做法 1(先試)**:

```
Fully transparent background, PNG with alpha channel, no checkerboard pattern.
```

**做法 2(做法 1 失敗時用,推薦)**:

```
Flat solid pure magenta (#FF00FF) background everywhere, no gradient, no texture,
no shadow on the background. Do not use magenta on any object.
```

> 拿到圖先放深色背景檢查,看到白框或棋盤格就改用做法 2。**大圖(角色牌、背景、橫幅)不需要去背**,不加這段。

### 10.4 拼圖通用規則(每張 3×3 拼圖都加)

```
Layout: a perfect 3 by 3 grid on a square 1:1 canvas, nine separate objects,
one object centered in each cell, reading order left-to-right then top-to-bottom.
Each object occupies about 70% of its cell with equal empty margin on all sides.
Objects must NOT touch, overlap, or cross cell borders. No grid lines, no
dividers, no frames, no numbers, no labels. All nine objects the same size and
the same style as one matching set.
```

### 10.5 生圖順序總表

| 順序 | 內容 | 檔案 | 比例 / 尺寸 | 類型 |
| --- | --- | --- | --- | --- |
| 1 | 牌背 | `cards/card-back` | 2:3(1024×1536) | 單張,**先做,確認風格** |
| 2 | 狼人 | `roles/werewolf` | 2:3 | 單張 |
| 3 | 平民 | `roles/villager` | 2:3 | 單張 |
| 4 | 預言家 | `roles/seer` | 2:3 | 單張 |
| 5 | 女巫 | `roles/witch` | 2:3 | 單張 |
| 6 | 獵人 | `roles/hunter` | 2:3 | 單張 |
| 7 | 守衛 | `roles/guard` | 2:3 | 單張 |
| 8 | 拼圖 A:階段與行動圖示 | `sheet-a` → `icons/*` | 1:1 | 3×3 拼圖 |
| 9 | 拼圖 B:狀態與結果圖示 | `sheet-b` → `icons/*` | 1:1 | 3×3 拼圖 |
| 10 | 白天背景 | `bg/day` | 16:9(1792×1024) | 單張 |
| 11 | 夜晚背景 | `bg/night` | 16:9 | 單張 |
| 12 | 大廳橫幅 | `bg/lobby-banner` | 約 2.35:1(2560×1092) | 單張 |
| 13 | 好人勝 / 狼人勝橫幅 | `bg/win-good`、`bg/win-wolf` | 3:2 | 2 張 |
| 14 | 座位頭像(選配) | `avatars/*` | 4×3 拼圖 | 見 10.6 |
| 15(Phase 3) | 白痴、狼王、白狼王 | `roles/idiot` 等 | 2:3 | 擴充角色時再做 |

> 1、2 放同一對話;其餘每張開新對話可,但**都要貼共用前綴並附上第 1、2 張當風格參考圖**,角色牌才不會漂移。

### 10.6 各項提示詞

#### 1. 牌背(`card-back`)

```
[共用前綴]
Portrait 2:3 playing-card back design. A large pale full moon centered, a lone wolf
silhouette howling in front of it on a small hill, pine forest silhouettes along the
bottom, a thin ornamental border in dim silver. Symmetrical, calm, mysterious.
Deep night blue background with subtle crimson glow at the moon's edge.
```

#### 2. 狼人(`roles/werewolf`)

```
[共用前綴]
Portrait 2:3 character card illustration. A tall faceless figure in a tattered dark
hooded cloak standing in a moonlit forest clearing, only two faint glowing amber eyes
visible under the hood, one clawed hand slightly raised at chest height, hints of grey
fur at the cuffs. Crimson rim light from the left, full moon behind. Front-facing,
centered, menacing but stylized.
```

#### 3. 平民(`roles/villager`)

```
[共用前綴]
Portrait 2:3 character card illustration. A faceless villager in a simple peasant
tunic and patched cloak holding a small oil lantern with warm amber light, standing on
a dark village path, wooden cottages with lit windows blurred behind. Warm amber rim
light on one side, face in shadow. Humble, quiet, hopeful mood. Front-facing, centered.
```

#### 4. 預言家(`roles/seer`)

```
[共用前綴]
Portrait 2:3 character card illustration. A faceless robed seer in a deep indigo
hooded robe, both hands cupped around a softly glowing crystal ball that casts pale
silver-blue light upward onto the hood, tiny stars and faint rune marks floating
around. Silver-blue rim light, dark mystical backdrop. Front-facing, centered, calm.
```

#### 5. 女巫(`roles/witch`)

```
[共用前綴]
Portrait 2:3 character card illustration. A faceless witch with a wide pointed hat in
deep violet and black, holding two small glass potion bottles — one glowing soft green
in her left hand, one glowing crimson in her right hand — a candle-lit cauldron faintly
visible below. Violet and crimson rim light. Front-facing, centered, enigmatic.
```

#### 6. 獵人(`roles/hunter`)

```
[共用前綴]
Portrait 2:3 character card illustration. A faceless hunter in a worn dark-green hooded
cloak and leather bracers, holding an old flintlock rifle diagonally across the body,
a pine forest and misty moon behind, a dead-tree silhouette to one side. Amber rim light
from the right, face in shadow under a brimmed hat. Front-facing, centered, steady.
```

#### 7. 守衛(`roles/guard`)

```
[共用前綴]
Portrait 2:3 character card illustration. A faceless guardian in dark steel half-plate
armor over a dark blue tabard, holding a large kite shield with a plain worn crest
(no text, no symbols resembling letters) planted in front, a stone village gate and
torch fire behind. Warm amber rim light from torchlight, face hidden under the helm.
Front-facing, centered, protective and solid.
```

#### 8. 拼圖 A(`sheet-a.png`):階段與行動圖示

提示詞 = 共用前綴 + 拼圖通用規則 + 下面這段 + 背景那行(10.3)。

```
Nine game UI icons, each a simple bold emblem readable at small size.
Cell 1 (top-left): a pale full moon with a thin cloud, night phase icon.
Cell 2 (top-center): a warm rising sun with soft rays over a tiny hill, day phase icon.
Cell 3 (top-right): a wolf claw with three crimson slash marks, wolf attack icon.
Cell 4 (middle-left): a small glowing green potion bottle with a cork, antidote icon.
Cell 5 (center): a small purple-black potion bottle with a skull mark on the glass, poison icon.
Cell 6 (middle-right): a kite shield with a soft silver glow, guard icon.
Cell 7 (bottom-left): an open eye with a silver iris above a small crystal, seer check icon.
Cell 8 (bottom-center): a flintlock pistol pointing up-right with a faint muzzle spark, hunter shot icon.
Cell 9 (bottom-right): a raised hand with a crimson check mark floating above it, vote icon.
```

| 格 | 檔名 | 用途 |
| --- | --- | --- |
| 1 | `icon-night` | 夜晚階段 |
| 2 | `icon-day` | 白天階段 |
| 3 | `icon-wolf-attack` | 狼人擊殺 |
| 4 | `icon-antidote` | 女巫解藥 |
| 5 | `icon-poison` | 女巫毒藥 |
| 6 | `icon-guard` | 守衛守護 |
| 7 | `icon-seer-check` | 預言家查驗 |
| 8 | `icon-hunter-shot` | 獵人開槍 |
| 9 | `icon-vote` | 投票 |

#### 9. 拼圖 B(`sheet-b.png`):狀態與結果圖示

附上 sheet-a 當風格參考圖。

```
Nine game UI icons, each a simple bold emblem readable at small size, same style as the reference sheet.
Cell 1 (top-left): a small weathered tombstone with a single wilted flower, dead player icon.
Cell 2 (top-center): a speech bubble with three small dots, speaking player icon.
Cell 3 (top-right): a ballot box with a slot and a small paper entering it, ballot icon.
Cell 4 (middle-left): a pair of closed sleepy eyes with tiny stars, sleeping / night waiting icon.
Cell 5 (center): a small pillar candle with a warm flame, last words icon.
Cell 6 (middle-right): a muted microphone with a diagonal slash, mute microphone icon.
Cell 7 (bottom-left): a plain silver sheriff badge in the shape of a five-pointed star with no text, sheriff icon.
Cell 8 (bottom-center): a broken chain link, disconnected player icon.
Cell 9 (bottom-right): a small crown with three points in tarnished gold, winner icon.
```

| 格 | 檔名 | 用途 |
| --- | --- | --- |
| 1 | `icon-dead` | 死亡座位 |
| 2 | `icon-speaking` | 發言中 |
| 3 | `icon-ballot` | 開票 |
| 4 | `icon-sleep` | 夜晚等待 |
| 5 | `icon-lastwords` | 遺言 |
| 6 | `icon-mute` | 夜晚請關麥 |
| 7 | `icon-sheriff` | 警長(Phase 3 預留) |
| 8 | `icon-offline` | 離線 |
| 9 | `icon-winner` | 勝利 |

#### 10. 白天背景(`bg/day`)

```
[共用前綴 — 但這張改為暖色白天]
Wide 16:9 background illustration for a game table. A medieval mountain village town
square at golden late afternoon, low warm amber sunlight, long soft shadows, wooden
cottages and a stone well in the distance, a pine-forest ridge on the horizon. Very
low contrast and slightly blurred, no characters in the foreground, large calm empty
area in the center so UI can sit on top. Subtle woodblock-print grain. Slightly darker
vignette at the edges.
```

#### 11. 夜晚背景(`bg/night`)

```
[共用前綴]
Wide 16:9 background illustration for a game table. The same medieval mountain village
at deep night, a huge pale full moon, dark pine forest ridge, a few windows glowing
faint amber, thin mist along the ground, a distant wolf silhouette on a hill. Very low
contrast and slightly blurred, large calm empty area in the center so UI can sit on
top. Woodblock-print grain texture. Darker vignette at the edges.
```

#### 12. 大廳橫幅(`bg/lobby-banner`)

```
[共用前綴]
Ultra-wide cinematic banner, about 2.35:1. A moonlit forest village seen from a hillside,
a giant pale moon on the right, layered dark pine forest in fog, a small cluster of
cottages with faint amber lights on the left, a solitary wolf silhouette on a distant
ridge. Dark navy and grey woodblock-print look, strong grain, darker toward the bottom
so text can sit on the lower part. No characters in the foreground.
```

#### 13. 結算橫幅(`bg/win-good`、`bg/win-wolf`)

好人勝:

```
[共用前綴]
Landscape 3:2 banner. Dawn breaking over a quiet village, villagers' silhouettes
standing together holding lanterns at the town square, golden light rising behind the
roofs, the moon fading. Warm amber and soft blue, hopeful, calm. No text.
```

狼人勝:

```
[共用前綴]
Landscape 3:2 banner. A deserted village square under a blood-crimson full moon, a
pack of wolf silhouettes standing on a rooftop and the hill behind, empty lanterns
on the ground, long dark shadows. Deep navy and crimson, ominous but not gory. No text.
```

#### 14. 座位頭像(選配,`avatars/*`,4×3)

目的:讓座位有識別度又不洩漏身份。如果覺得「號碼 + 暱稱」就夠,可略過。

提示詞 = 共用前綴 + 下面這段(版面改為 4 欄 × 3 列、共 12 格,其餘規則同 10.4)+ 背景那行。

```
Twelve round portrait emblems of faceless villagers, each wearing a different simple
silhouette style: a hooded cloak, a straw hat, a headscarf, a knit cap, a blacksmith
leather cap, a baker's cap, a fisherman's hat, a shepherd's hood, a hat with a feather,
a wide brim hat, a kerchief, a plain bare silhouette. Each emblem a different muted accent
color ring (amber, teal, plum, olive, rust, slate, ochre, sage, burgundy, steel blue,
dusty rose, sand). All twelve the same size and the same style.
Layout: a perfect 4 columns by 3 rows grid on a 4:3 canvas, one emblem centered in each
cell about 70% of the cell size, no grid lines, no labels.
```

### 10.8 省額度版:用拼圖把張數壓到最少(**實際生圖照這節走**)

GPT Image 2 免費版有張數額度,所以改成「一張生成 → Python 切成多張」。10.6 的單張提示詞保留當**額度充足時的高品質備案**。

| 順序 | 生成張數 | 一張產出 | 內容 | 版面 |
| --- | --- | --- | --- | --- |
| **G1** | 1 | 8 張牌 | 牌背 + 6 角色牌 + 白痴(Phase 3 預留) | 4 欄 × 2 列直式牌,畫布 4:3 |
| **G2** | 1 | 9 個圖示 | 拼圖 A(階段與行動) | 3×3,畫布 1:1 |
| **G3** | 1 | 9 個圖示 | 拼圖 B(狀態與結果) | 3×3,畫布 1:1 |
| **G4** | 1 | 4 張背景 | 白天、夜晚、好人勝、狼人勝 | 2×2,畫布 3:2 |
| **G5** | 1 | 1 張 | 大廳橫幅 | 2.35:1 單張 |
| **G6** | 1 | 12 個頭像 | 座位頭像(選配) | 4×3,畫布 4:3 |

- 合計 **6 張生成 → 約 52 個素材**。額度吃緊時,**依 G1 → G2 → G3 → G4 → G5 → G6 的順序做**,做到哪就先接到哪,沒做的素材由 `assets.js` 自動退回 emoji / CSS 漸層。
- 可再壓縮:G2 + G3 合併成 4 欄 × 5 列(20 格,1 張出 18 個圖示),但格數越多越容易漏格或糊,**建議先試分開版**。
- 大廳橫幅(G5)若沒額度,可直接把 G4 的夜晚背景裁成橫幅替代。
- 風格參考:G1 做完後,**後面每張都附 G1 當參考圖**;若免費版不能附圖,就重貼共用前綴(10.2)並在提示詞開頭加一句「same style as a dark painterly moonlit tarot-card set」。

#### 拼圖通用規則(4 欄 × 2 列直式牌,G1 用)

```
Layout: a perfect 4 columns by 2 rows grid on a 4:3 landscape canvas, eight separate
portrait playing cards (each card 2:3 ratio), one card per cell, reading order
left-to-right then top-to-bottom. Each card fills about 92% of its cell with an equal
thin gap on all sides. Cards must NOT touch, overlap, or cross cell borders. No grid
lines, no dividers, no numbers, no labels. All eight cards the same size and the same
painterly style as one matching card set. Each card has a thin dim-silver ornamental border.
Flat dark neutral charcoal (#1A1A1A) background between cards.
```

#### G1 提示詞(`sheet-cards.png`)

提示詞 = 共用前綴(10.2)+ 上面版面規則 + 下面這段。**這張不去背,用炭灰底,切圖時直接依格線裁。**

```
Eight character cards of one set, faceless silhouette style, front-facing, centered.
Cell 1 (top-left): CARD BACK. A large pale full moon centered, a lone wolf silhouette
  howling on a small hill, pine forest silhouettes along the bottom, deep night blue
  with crimson glow at the moon's edge. Symmetrical, no character.
Cell 2 (top, 2nd): WEREWOLF. A tall faceless figure in a tattered dark hooded cloak,
  two faint glowing amber eyes under the hood, one clawed hand raised, grey fur at the
  cuffs, moonlit forest clearing, crimson rim light.
Cell 3 (top, 3rd): VILLAGER. A faceless villager in a simple peasant tunic holding a small
  oil lantern with warm amber light, dark village path, cottages with lit windows blurred
  behind, warm amber rim light.
Cell 4 (top-right): SEER. A faceless seer in a deep indigo hooded robe, both hands cupped
  around a glowing crystal ball casting silver-blue light on the hood, tiny stars and
  faint rune marks floating around.
Cell 5 (bottom-left): WITCH. A faceless witch in a wide pointed hat, deep violet and black,
  holding two small glass potion bottles — one glowing green, one glowing crimson —
  a candle-lit cauldron faintly visible below.
Cell 6 (bottom, 2nd): HUNTER. A faceless hunter in a worn dark-green hooded cloak and
  leather bracers holding an old flintlock rifle diagonally, pine forest and misty moon
  behind, amber rim light.
Cell 7 (bottom, 3rd): GUARD. A faceless guardian in dark steel half-plate armor over a dark
  blue tabard, holding a large kite shield with a plain worn crest planted in front,
  stone village gate and torch fire behind, amber torchlight.
Cell 8 (bottom-right): IDIOT (Phase 3 reserve). A faceless jester in a muted two-tone hood
  with three drooping bell tips, one hand scratching its head, a lopsided lantern,
  dusk village square behind, soft amber rim light.
```

| 格 | 檔名 | 目標尺寸 |
| --- | --- | --- |
| 1 | `cards/card-back` | 424×636(WebP) |
| 2 | `roles/werewolf` | 424×636 |
| 3 | `roles/villager` | 424×636 |
| 4 | `roles/seer` | 424×636 |
| 5 | `roles/witch` | 424×636 |
| 6 | `roles/hunter` | 424×636 |
| 7 | `roles/guard` | 424×636 |
| 8 | `roles/idiot` | 424×636(Phase 3 備用) |

> 暗夜對決的新角色牌不沿用這張拼圖,另開一張,見 14.6。

> 4:3 畫布若為 1536×1024,每張牌約 384×~512,縮放後會略軟;如果實際畫面上牌太糊,再單獨用 10.6 的單張提示詞補做該張。

#### G2、G3 提示詞(`sheet-a.png`、`sheet-b.png`)

直接用 10.6 的 **8. 拼圖 A**、**9. 拼圖 B**(含共用前綴、10.4 拼圖通用規則、10.3 背景那行)。

#### G4 提示詞(`sheet-bg.png`):四張背景一次生

```
[共用前綴]
Layout: a perfect 2 columns by 2 rows grid on a 3:2 landscape canvas, four separate
landscape scene illustrations, each filling its entire cell edge to edge, separated by a
thin 8px pure black gap. No frames, no labels. All four share the same painterly
woodblock-grain style and the same village.
Cell 1 (top-left): DAY BACKGROUND. Medieval mountain village square at golden late
  afternoon, low warm amber sunlight, wooden cottages and a stone well, pine ridge on the
  horizon. Very low contrast and slightly blurred, no characters, large calm empty center.
Cell 2 (top-right): NIGHT BACKGROUND. The same village at deep night, a huge pale full moon,
  dark pine ridge, a few faint amber windows, thin ground mist, distant wolf silhouette on
  a hill. Very low contrast and slightly blurred, large calm empty center.
Cell 3 (bottom-left): GOOD WINS BANNER. Dawn breaking over the village, silhouettes of
  villagers standing together holding lanterns, golden light behind the roofs, the moon
  fading. Warm amber and soft blue, hopeful.
Cell 4 (bottom-right): WOLVES WIN BANNER. Deserted village square under a blood-crimson
  full moon, a pack of wolf silhouettes on a rooftop and the hill, empty lanterns on the
  ground. Deep navy and crimson, ominous, not gory.
```

| 格 | 檔名 | 目標尺寸 |
| --- | --- | --- |
| 1 | `bg/day` | 1280×853 → WebP |
| 2 | `bg/night` | 1280×853 |
| 3 | `bg/win-good` | 1000×667 |
| 4 | `bg/win-wolf` | 1000×667 |

> 背景本來就是低對比 + 模糊,低解析度放大後不明顯,適合拼圖;勝利橫幅若想更銳利再補單張。

#### G5、G6

- **G5** 用 10.6 的 **12. 大廳橫幅** 單張。
- **G6** 用 10.6 的 **14. 座位頭像**(4×3)。

#### 切圖腳本(Claude 負責,Python + Pillow)

```
1. 讀 sheet → 依列 / 欄數等分(格線 ± 容差,自動偵測炭灰 / 黑色間隙修正)
2. 每格往內縮 1–2% 去邊(避免殘邊)
3. 洋紅底的圖示 → 以色彩距離去背並輕微羽化 → 存 PNG 預覽
4. 縮放到目標尺寸 → WebP(牌 / 背景 q≈82;圖示帶 alpha)
5. 輸出到 vue-app/public/werewolf/{cards,roles,icons,bg,avatars}/
6. 切完輸出一張「接觸表」讓你確認每格是否對應、有無漏格
```

### 10.7 後處理與驗收(Claude 負責)

| 步驟 | 內容 |
| --- | --- |
| 1 | 單張大圖 → 縮到目標寬度(牌 848px 寬、背景 1920px 內、大廳橫幅 2560px)→ 轉 WebP(品質約 82),單檔盡量 < 120KB(大廳橫幅 < 350KB) |
| 2 | 拼圖 → 以 Python / Pillow 依格線裁切 → 去洋紅底(若採做法 2)→ 縮到 128×128(圖示)/ 192×192(頭像)→ 轉 WebP(帶 alpha) |
| 3 | 原始圖存 `docs/assets/werewolf-source/`(對照 `docs/assets/mountain-lodge-source/`),成品放 `vue-app/public/werewolf/{cards,roles,icons,bg,avatars}/` |
| 4 | 更新 `data/assets.js` 的 `img` 欄位,視覺檢查日夜兩種主題 |
| 5 | 驗收:放深色與淺色背景檢查去背邊緣;確認 6 張角色牌風格一致;確認手機極簡座位尺寸下圖示仍可辨識 |

> 總量預估:角色牌 7 張 × ~60KB + 背景 / 橫幅 5 張 × ~100KB + 圖示 18 個 × ~8KB ≈ **1.1MB**,在 Phase 2 目標內。

---

## 十一、命名與版權

- 「狼人殺」是通用的玩法名稱,但部分商業版本已註冊商標與卡面美術。本專案**暫名「月夜村莊」**,規則使用通用玩法,**美術全部為原創生成**,不描摹、不參考任何現有商業卡牌。
- 登記到 Portal 的 `tools.js` 時,名稱、標語請避免使用特定商業版本的專有名詞。對外介紹可以寫「狼人殺類推理遊戲」。
- 生圖提示詞中不出現任何現有遊戲、品牌、藝術家的名稱。

---

## 十二、驗收項目

### Phase 1

- [ ] 6～12 人皆可開局,角色配置與 4.1 一致;人數不符時開始鈕鎖住並說明原因。
- [ ] 夜晚依「守衛 → 狼人 → 女巫 → 預言家」進行,每步時長固定,無角色 / 已死亡者看到相同占位畫面。
- [ ] 夜晚結算符合 4.3:奶穿、毒殺不能開槍、守衛不可連守、女巫首夜自救規則。
- [ ] 預言家結果只出現在預言家自己的 payload;抓封包確認他人客戶端**永遠收不到**未公開身份。
- [ ] 狼人頻道文字、擊殺提名只有狼人收到。
- [ ] 白天發言計時、提早結束、逾時自動跳下一位;投票、平票 PK、仍平票無人出局。
- [ ] 勝負判定:屠邊 / 屠城切換正確;獵人開槍後再判一次勝負。
- [ ] 斷線重連:夜晚中、發言中、投票中重新整理,都回到正確畫面且不洩漏。
- [ ] 遊戲中新加入者成為觀戰者;結算後可升為玩家。
- [ ] 玩家離開 / 被踢:不中止整局,座位視為出局並重新檢查勝負。
- [ ] 畫面滿版不捲動:iPhone SE(375×667)、iPhone 14、手機橫向、iPad、筆電 1366×768、桌機 1920×1080,至少測 6 / 7 / 9 / 10 / 12 人(涵蓋三種盤面格線)。
- [ ] 內容文字不低於 16px;可點元素不小於 44×44px。
- [ ] 真相回放完整列出每晚與每日資料。
- [ ] 後端 `npm test`(於 `server/`)全數通過,新增 `unit/werewolf` 與 `integration/werewolf` 測試。
- [ ] `DEV_BOTS` / 單人試玩在上線前關閉。

### Phase 2

- [ ] 角色牌 7 張風格一致,牌背與山中別館的牌背能一眼區分但同家族。
- [ ] 所有圖示去背乾淨,深淺主題皆可辨識。
- [ ] `assets.js` 全部填入 `img`,移除 emoji 佔位後無破圖。
- [ ] 圖片總量 ≤ 約 1.2MB,首屏載入不明顯變慢。

---

## 十三、決策紀錄與待確認

### 已確認(2026-12-01)

| 項目 | 決定 |
| --- | --- |
| 勝負規則 | 6 人局屠城、7 人以上屠邊(大廳可切換) |
| 白天投票 | **公開誰投誰**(與原桌遊一致) |
| 正式名稱 | 「月夜村莊」 |
| 主持方式 | **系統自動法官**(伺服器擔任主持人,不需要真人);真人法官列 Phase 3 選配 |
| 圖片範圍 | **全做**(含座位頭像、結算橫幅),分批生成,照 10.8 省額度版;額度不足時依 G1→G6 順序,缺的素材退回 emoji |

### 仍待確認(有預設值,不拍板也能開工)

1. 放逐後是否翻開被放逐者身份?(預設:不翻,留到結算)
2. 女巫自救、首夜遺言是否採 4.6 暫定值?
3. 死者預設只看公開資訊?(預設:是,防 Discord 語音洩漏)
4. Phase 1 是否做警長?(預設:不做)
5. 共用程式抽到 `shared/` 或複製進 werewolf?(預設:複製)

---

## 十四、擴充規劃:暗夜對決模式(草案,尚未實作)

> 狀態:**僅規劃**。排在第一次真人實測之後,是否開工依實測結果決定(見 14.7)。
> 設計參考:《奇樂》的多警察、醫生、狙擊手、恐怖份子玩法。該名稱只用於內部設計筆記,對外名稱、角色文案與美術照第十一章原則,一律使用「暗夜對決」與自有素材。
> 目標:一局 30 分鐘內、快節奏、不依賴警長 / 警徽流。

### 14.1 值得移植的四個設計

| # | 設計 | 玩法 | 要解決的問題 / 體驗提升 | 在本專案的基礎 |
| --- | --- | --- | --- | --- |
| 1 | **多預言家共商** | 2–3 名預言家夜晚一起睜眼,在專屬頻道討論,**統一查驗一人**,結果是**具體角色**(不只好壞) | 單一預言家首刀後好人容易盲猜;改為團隊後好人夜晚也有密謀樂趣、資訊量大增,適合無警長局 | 狼人頻道(`ww:wolf-chat`)與提名多數決可改為通用「陣營夜間頻道」 |
| 2 | **醫生(針筒)** | 每晚對一人打針(擋刀)。**允許**連兩晚打同一人,但第二晚若該人沒被狼刀(空針),**該人死亡** | 守衛連守是「規則禁止」(按鈕反灰),醫生是「允許操作、後果自負」;狼人可故意空刀,誘使醫生重複保人而針死神職 | 沿用 `lastGuard` 的「上一晚目標」記錄方式 |
| 3 | **狙擊手(有限子彈)** | 好人陣營,整局 1–2 發子彈(預設 1),夜晚可主動狙殺一人 | 無警長局好人只能靠白天投票,較被動;狙擊手可清掉明顯的悍跳狼,但開錯會誤殺神職 | 與女巫毒藥的結算方式相近 |
| 4 | **恐怖份子(白天自爆)** | 狼人陣營,白天隨時可自爆帶走一人,**立即中斷白天、進入黑夜** | 打破冗長發言僵局,避免好人明牌後狼人只能等投票的垃圾時間 | 即原列 Phase 3 的「白狼王」,建議併入本模式一起做 |

### 14.2 板子分流

大廳的板子選擇分成兩個系列,**共用同一套 `gameLogic.js` 狀態機**:

| 系列 | 勝利條件 | 人數 | 角色 | 節奏 |
| --- | --- | --- | --- | --- |
| **經典月夜**(現有) | 屠邊 / 屠城(依現行設定) | 6–12 人(現行程式) | 狼人、平民、預言家(驗好壞)、女巫、獵人、守衛、搗亂者 | 邏輯盤點、解藥 / 毒藥博弈 |
| **暗夜對決**(新增) | 好人勝:狼人陣營全滅。狼人勝:**所有預言家出局** 或 **存活狼人陣營人數 ≥ 好人** | 8 / 10 / 12 人 | 多預言家、醫生、狙擊手、平民 vs. 狼人、恐怖份子、間諜 | 火力高、團隊夜間密謀、無警長 |

角色張數建議草案(未平衡,需實測):

| 人數 | 狼人 | 恐怖份子 | 間諜 | 預言家 | 醫生 | 狙擊手 | 平民 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 8 | 2 | 1 | 0 | 2 | 1 | 1 | 1 |
| 10 | 2 | 1 | 1 | 2 | 1 | 1 | 2 |
| 12 | 3 | 1 | 1 | 3 | 1 | 1 | 2 |

### 14.3 角色與能力(新增部分)

| 角色 | 陣營 | 能力 | 待定 |
| --- | --- | --- | --- |
| 醫生 | 好人(神) | 見 14.1 #2;取代守衛(本模式不放女巫) | 能否對自己打針 |
| 狙擊手 | 好人(神) | 夜晚主動狙殺,子彈用完即無能力;可選擇不開槍 | 子彈 1 或 2 發 |
| 恐怖份子 | 狼人 | 夜晚參與狼隊討論與擊殺;白天可自爆帶走一人 | 可自爆的階段(建議:發言、投票、PK);被帶走者與自爆者有無遺言(建議:無) |
| 間諜 | 狼人 | 夜晚**單獨**查驗一人的具體角色,**不進狼隊頻道** | 與狼人是否互相知道身份;是否計入「狼人 ≥ 好人」(建議:計入) |

### 14.4 夜晚順序與結算

步驟全集(依結算邏輯排序),板子沒有的角色整步跳過(現行 `nightStepsFor` 已是這個做法),保留的步驟維持固定時長防洩漏:

```js
const ALL_NIGHT_STEPS = [
  'guard',   // 守衛;暗夜對決為醫生打針
  'wolves',  // 狼人 + 恐怖份子共同討論擊殺
  'spy',     // 間諜單獨查驗具體角色
  'sniper',  // 狙擊手開槍
  'witch',   // 女巫解藥 / 毒藥
  'seer',    // 預言家(多人同時進入,開啟共商頻道)
];
```

`resolveNight` 新增:

| 情況 | 結果 |
| --- | --- |
| 醫生目標 ≠ 上一晚目標 | 一般擋刀 |
| 醫生目標 = 上一晚目標,且狼人刀的是該人 | 抵銷,平安無事 |
| 醫生目標 = 上一晚目標,但狼人沒刀該人 | **空針死亡**(死因 `needle_overdose`) |
| 醫生某晚沒打針 | 「上一晚目標」清空(比照現行 `lastGuard`) |
| 狙擊目標 | 直接加入死亡名單,**不受守衛 / 醫生保護**;能否觸發死後開槍設為可調(本模式目前沒有獵人) |

天亮一樣只公布誰死、不公布死因,真相回放再揭曉。

### 14.5 對現有程式的修改清單

| # | 修改 | 位置與注意事項 |
| --- | --- | --- |
| 1 | `BOARDS` 加系列區分與板子參數 | 現在以人數為鍵;需改為「系列 + 人數」。參數:`seerMode: 'alignment' \| 'exact_role'`、`seerCoop`、`sniperBullets`、`winMode` |
| 2 | 夜晚步驟擴充 | `NIGHT_ORDER` 加 `spy`、`sniper`;醫生可共用 `guard` 步驟或另立 `doctor` |
| 3 | 結算:醫生空針、狙擊 | `resolveNight`;新增死因 `needle_overdose`、`sniper` |
| 4 | **死因遮蔽** | `publicCause` 目前只遮 `wolves`、`poison`;**新死因必須一併加入**,否則天亮就洩漏死因 |
| 5 | **狼人陣營判定改看 `team`** | `checkWin`、`wolfSeats`、狼人頻道權限目前寫死 `role === 'wolf'`;恐怖份子、間諜需分別定義「陣營」與「能否進狼隊頻道」 |
| 6 | 新勝利條件 | 暗夜對決的「預言家全滅」與「狼 ≥ 好人」 |
| 7 | 陣營夜間頻道通用化 | 狼人聊天目前寫在 `WerewolfRoomPage.vue` 內;抽成 `FactionChat.vue`,`buildView` 增加 `nightChannel: 'wolves' \| 'seers' \| null`;兩個頻道訊息分開存,不可互相看到 |
| 8 | 預言家查驗 | 多人共商時改為提名多數決(比照狼人),`seerLog` 全體預言家共享;`exact_role` 模式記錄角色而非只有 `isWolf` |
| 9 | 白天自爆 | 新事件(草案 `ww:self-destruct { target }`);清掉進行中的發言 / 投票狀態後進入夜晚,並重新判勝負 |
| 10 | 前端與回放 | 板子選擇 UI、醫生 / 狙擊 / 間諜 / 自爆操作面板、回放顯示新死因;規則說明同步更新 |
| 11 | 測試 | 空針三種情況、狙擊穿透保護、新死因不外洩、兩頻道隔離、自爆中斷白天、新勝利條件 |

### 14.6 美術銜接

G1 拼圖第 8 格(白痴)**已生成並存成 `roles/idiot.webp`**,新角色需另開一張 2×2 拼圖(暫稱 G7),沿用 10.2 共用前綴(無臉剪影 + 暗色版畫),並附 G1 當風格參考:

| 角色 | 檔名 | 畫面描述 |
| --- | --- | --- |
| 醫生 | `roles/doctor` | 手持發光綠色玻璃針筒的剪影(不用女巫的雙藥水瓶構圖) |
| 狙擊手 | `roles/sniper` | 高處屋頂架著長管火繩槍,紅月剪影(需與獵人明顯區分) |
| 恐怖份子 | `roles/terrorist` | 斗篷下懷抱引信火藥桶、散發血紅微光的狼人剪影 |
| 間諜 | `roles/spy` | 隱身在村莊屋瓦陰影中、手持單筒望遠鏡的暗色剪影 |

### 14.7 執行順序

1. **現在不改規則。** 先用現有經典板子(6 人 / 9 人)找朋友實測(不足人數用測試機器人補),第一次在真實瀏覽器驗證:計時器同步、眼皮轉場(`WolfEyelids`)、語音關麥節奏、斷線重連。
2. 實測後若出現「沒有警長、好人資訊太少」或「平民局太悶」,再開工暗夜對決模式。
3. 建議分兩批:先做 14.1 的 #1–#3(共商、醫生、狙擊手),穩定後再做 #4 恐怖份子與間諜(牽涉白天流程中斷與陣營判定)。
4. 經典月夜保持不變,房主在大廳一鍵切換系列。

### 14.8 待確認

1. 8 / 10 / 12 人的角色張數(14.2 草案)。
2. 間諜與狼人是否互相知道身份。
3. 多預言家提名平票的處理(建議:比照狼人,隨機取一個被提名者)。
4. 狙擊手子彈數、醫生能否自打。
5. 恐怖份子自爆的可用階段與遺言。
6. 暗夜對決是否放搗亂者(建議:第一版不放)。

---

## 十五、近期修改紀錄

- 2026-12-02(文件同步):4.1、4.2、4.5、5.4、6.3、6.6、7.3、第八、十二、十三章改為符合現行程式的 6～12 人自動配置(原寫僅支援 6 / 9 / 12 人)。
- 2026-12-02(規劃):新增第十四章「暗夜對決模式」擴充草案(多預言家共商、醫生空針、狙擊手、恐怖份子、間諜),僅規劃、未改程式。

- 2026-12-01(調整):搗亂者的「他說了」判定改為**表態公告**——被指定者發言時,搗亂者按「😊 滿意 / 😈 不滿意」,全場看到「搗亂者很滿意」或「搗亂者希望你死去」。`ww:prank-confirm` 改為 `ww:prank-verdict`,新增公開欄位 `prankNotice`。副作用:全場會知道該發言者是被指定者(搗亂者身份仍不公開)。單元測試共 32 項。
- 2026-12-01(實作):5.5 六項全部完成。① 夜晚縮時:預設每步 15 秒、狼人步驟 +10 秒(`config.wolfStepExtraSeconds`);② 夜間預測:`ww:guess`,所有人(含死者)夜晚都看到同一個預測面板,預測只回給本人,結算計分、回放公布最神算子;③ 入夜 3 秒緩衝:伺服器 `night.startsAt`(`config.nightPreludeSeconds`),緩衝期間全員同畫面、不能行動;④ 過麥:換發言者全員聽交棒音、輪到我畫面邊緣閃、選配瀏覽器通知(`useWwNotify.js`,預設關,僅分頁不在前景才通知);⑤ 搗亂者判定:`ww:prank-confirm`(可撤銷、死後仍可記錄),回放顯示勳章;⑥ 快速陣營標記:`useWwTags.js`,純前端、依房號+局數存 localStorage。與提案差異:機器人不參與預測;預測為「猜中今晚出局者任一人即算中」。單元測試 +5 項(共 31 項)通過;**尚未在瀏覽器 / 多人實測**(手機版面、貼紙與預測面板在 46% 操作區內是否擠壓待檢查)。

- 2026-12-01(Phase 2 素材):用 GPT Image 2 生成 G1–G6 全部六張拼圖,原圖存 `docs/assets/werewolf-source/`,切圖後放 `vue-app/public/werewolf/`(約 1.2MB)。已接入:① 6 張角色牌 + 牌背(`RoleCard.vue`,名稱與說明由程式疊在下方漸層,圖上不烤字;白痴 `idiot.webp` 已存、未使用);② 17 個功能圖示(`sheriff.webp` 預留未使用;`bot` 仍是 emoji);③ 日夜背景(房間頁底層 20% 不透明度)與兩張勝利橫幅(結算卡片);④ 12 個座位頭像(`WolfSeat.vue`,依 `seatNo-1`)。**座位與回放的小角色圖示(20–32px)刻意仍用 emoji**,整張立繪縮太小看不清,故 `ROLE_ASSETS.img` 維持 `false`,另用 `art: true` + `roleArt()` 給牌面用。**大廳橫幅 `bg/lobby-banner.webp` 只存檔、未放進頁面**(入口頁用共用 `RoomEntry.vue`,待決定是否在 `WerewolfLobbyPage.vue` 外層加)。與規格差異:背景與勝利橫幅原圖僅約 755px 寬,未放大到 1280/1000。`vite build` 通過;**尚未在瀏覽器實際檢視**(牌面文字對比、背景疊底、結算橫幅、頭像大小皆未驗證)。

- 2026-12-01(實作):Phase 1 系統完成。與規劃的差異:① 夜晚不做「假行動面板」,改為固定步驟時長;② 加入 `ww:bots` 測試機器人(`NODE_ENV!=='production'` 或 `WW_DEV_BOTS=1` 才啟用,上線前確認 Render 為 production);③ 提供 `deadSeeAll` 與計時設定;④ 前端沿用共用 `RoomEntry / RoomLobby / RoomHeader` 元件。仍待做:真人實測、手機版面實機檢查、Phase 2 圖片。

- 2026-12-01:建立本文件(評估、規則、UI、技術架構、Phase 2 生圖提示詞)。尚未開始實作。
- 2026-12-09:狼人文字頻道改為房主設定 `wolfChat`(預設關閉)。傳統狼人殺沒有文字頻道,狼人靠提名標記協調;3D 版另有睜眼手勢,見 [werewolf-3d-plan.md](werewolf-3d-plan.md)。
