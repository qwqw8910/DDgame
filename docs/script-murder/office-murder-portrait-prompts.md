# 《辦公室謀殺案》角色立繪出圖提示詞

> 用途：每個角色一張半身立繪。遊戲裡會用在手冊頂部、序章揭曉角色、發言聚光燈、人物表、投票、開票、兇手檔案、身分公開。
> 程式已經接好：劇本 JSON 的 `roles[].portrait`、`victim.portrait` 填檔名就會生效，沒填就顯示名字第一個字（見 `vue-app/src/apps/script-murder/components/SmPortrait.vue`）。
> 搭配：[office-murder-art-prompts.md](office-murder-art-prompts.md)（地圖與封面的提示詞，畫風要跟它們一致）。

---

## 0. 做法

### 0.1 一張合照出三個人，再裁切

Figma 的生圖只吃文字、不能給參考圖，分開生的話每個人的畫風、光線都會不一樣。所以：

- **一次生成三個人並排的半身合照**（同一張圖 → 畫風、光線、色調一定一致），之後裁成單人。
- 6 個人物分兩張合照：
  - **合照一**：陳志遠｜林雅雯｜張浩然
  - **合照二**：王建德｜偵探｜李無義（死者）
- 要求尺寸 **1536×1024（3:2）**。三人各占約 512px 寬，裁成 3:4 的單人圖約 512×683。

### 0.2 省點數的順序

1. 先用便宜的模型 `gemini-3.1-flash-lite-image` 生合照一，確認畫風、構圖、三人間距。不滿意就改提示詞重試，最多 2 次。
2. 確定後換 `gpt-image-2.5-flare`（預設）出合照一正式版，再用**同一份提示詞**出合照二。
3. 預估總共 4～6 次。

### 0.3 不能爆雷（最重要）

這本劇本**連兇手自己都不知道是兇手**（`hiddenKiller`），所以：

- **四位嫌疑人要畫得一樣可疑、一樣普通**：同樣的姿勢、角度、光線、表情強度。不能有人特別陰沉、特別無辜、特別有魅力。
- **任何會變成線索的東西都不能畫**（物證只能有一個版本，圖不能多出文字裡沒有的線索）。各角色的禁止清單在第 2 節。
- 不畫血、傷、凶器、咖啡杯、保溫杯、紙袋、文件上的字。

### 0.4 圖裡不放文字

名字、身分、角色顏色、印章都由程式疊上去。圖只負責人像。

---

## 1. 共用風格前綴（兩張合照都貼在最前面）

畫風對齊現有封面（`cover.webp`）：電影感扁平插畫、深藍灰、黃昏橘紅、柔和顆粒。

```
Moody cinematic noir illustration, flat vector shapes with soft painterly cel shading and
clearly visible film grain, dark low-key lighting with strong chiaroscuro. Muted noir
palette: deep navy and slate grey shadows (#1E2A3A, #4B5563), warm beige highlights
(#EDE6D6), accents of muted brick red (#9B3B3B) and dusk orange. Same art style as a dark
modern office at dusk with orange city lights glowing through half-closed blinds. Not
anime, not webtoon, not bright, not clean: dim, grainy, atmospheric, like a frame from a
noir mystery film.
A group lineup of three mature adult East Asian (Taiwanese) office characters standing
side by side, evenly spaced, each shown from the waist up, each turned slightly in a
three-quarter view and looking straight at the viewer. All three have the SAME framing,
the same head size and eye level, and the SAME expression: lips closed, no smile,
neutral and guarded, slightly wary eyes. Identical dramatic lighting on all three: a
warm orange desk-lamp key light on the left side of each face, the right side of each
face falling into cool blue shadow, with a thin cool blue rim light. Realistic mature
faces with subtle signs of age and tiredness. Dark softly blurred office background
with faint orange light stripes from window blinds, identical behind all three. Clear
dark empty space between the figures so each one can be cropped into its own portrait.
No text, no letters, no numbers, no logos, no name tags, no badges, no watermark.
No blood, no injuries, no bruises, no weapons, no cups, no bags, no papers in hands.
3:2 landscape.
```

> 第一版前綴（試稿用）畫出來太乾淨、太亮、偏日系漫畫，年紀也太年輕、有人微笑。上面是修正後的版本：加了暗調、明暗對比、暖橘／冷藍分光、底片顆粒、成熟的臉、三人都不笑。

---

## 2. 角色設定卡

年紀、外貌是依手冊推定的（手冊沒寫外貌），可以改。**禁止**欄是會爆雷或多出線索的東西，一定不能出現。

### 陳志遠（A）死者的同事・採購專員

| 項目 | 設定 |
|---|---|
| 年紀 | 二十八、九歲，部門裡最年輕 |
| 外貌 | 瘦、短髮整齊、細框眼鏡，看起來認真、有點拘謹 |
| 穿著 | 深灰色針織開襟衫，裡面是素色高領內搭（偵訊時他已經換過衣服，所以**不畫襯衫**） |
| 表情 | 中性、略為戒備 |
| **禁止** | 襯衫袖口、任何污漬或血跡；文件、合約；稽核相關物品 |

```
LEFT: a slim man in his late twenties, neat short black hair, thin-framed glasses,
earnest and slightly reserved look, wearing a plain dark grey knit cardigan over a
plain dark high-neck top, no collar, no shirt cuffs visible, hands not visible.
```

### 林雅雯（B）死者的妻子

| 項目 | 設定 |
|---|---|
| 年紀 | 三十七、八歲（和李無義、張浩然是大學同學） |
| 外貌 | 中長髮、髮尾內彎，氣質溫和，略顯疲憊 |
| 穿著 | 米色風衣、素色圍巾 |
| 表情 | 中性、略為戒備（**不要**刻意畫成哀傷或驚恐） |
| **禁止** | 臉上的瘀傷或厚妝遮瑕（瘀傷與粉底是線索 L11）；包包、保溫杯、照片；用頭髮遮半邊臉（會暗示瘀傷） |

```
CENTER: a woman in her late thirties with fine lines around her eyes, shoulder-length dark hair with softly curled
ends, both sides of the face fully visible, tired look,
natural light makeup, clean unmarked skin, wearing a beige trench coat and a plain
muted scarf, no bag, no jewelry except small stud earrings.
```

### 張浩然（C）死者的上司・採購部經理

| 項目 | 設定 |
|---|---|
| 年紀 | 三十七、八歲 |
| 外貌 | 端正、頭髮側分、看起來穩重可靠 |
| 穿著 | 合身深藍西裝外套、白襯衫、不打領帶 |
| 表情 | 中性、略為戒備（不要畫得特別帥或特別溫柔，否則會暗示婚外情） |
| **禁止** | 手錶特寫、婚戒特寫、文件與會議資料、手機 |

```
RIGHT: a man in his late thirties with a few faint lines on his forehead, side-parted short hair, composed and reliable
look, wearing a fitted dark navy suit jacket over a white open-collar shirt, no tie,
hands not visible.
```

### 王建德（D）海之霸企業業務代表

| 項目 | 設定 |
|---|---|
| 年紀 | 四十五歲左右 |
| 外貌 | 略圓臉、頭髮往後梳、看起來圓滑但有點緊張 |
| 穿著 | 灰褐色西裝、深色領帶 |
| 表情 | 中性、略為戒備（和其他嫌疑人一樣的強度） |
| **禁止** | **牛皮紙袋、現金**（線索 L1）；**員工識別證夾、名牌**（線索 L17）；手腕上的傷或血、面紙（線索 L17）；海之霸的商標 |

```
LEFT: a man around forty-five, slightly round face, hair combed back, smooth
salesman look with a hint of nervousness, wearing a taupe grey suit and a dark tie,
no lanyard, no ID badge, no clip on the pocket, wrists and hands not visible.
```

### 偵探（DET）

任何玩家都可能拿到偵探，所以畫成**看不清長相的剪影**，誰拿到都能代入。

| 項目 | 設定 |
|---|---|
| 外貌 | 帽簷壓低、臉大半在陰影裡，只看得到下巴輪廓；性別不明顯 |
| 穿著 | 深色風衣、立起的領子、軟呢帽 |
| **禁止** | 清楚的五官；警徽、證件 |

```
CENTER: a detective of indeterminate gender in a dark trench coat with a raised
collar and a fedora pulled low, the face mostly hidden in shadow with only the jaw
line catching the rim light, calm and observant posture, no badge.
```

### 李無義（死者）採購部主管

只在序章出現，遊戲裡會自動轉成黑白。

| 項目 | 設定 |
|---|---|
| 年紀 | 三十七、八歲 |
| 外貌 | 下巴微抬、嘴角帶點輕蔑，看起來傲慢 |
| 穿著 | 深色西裝、條紋領帶 |
| **禁止** | 傷口、血、嘔吐物、石頭擺件、保溫杯、咖啡；不要畫成死亡的樣子（這是生前的照片） |

```
RIGHT: a man in his late thirties, chin slightly raised, a faint arrogant smirk,
sharp confident look, wearing a dark suit with a striped tie, shown alive and
healthy, like a formal company portrait.
```

---

## 3. 完整提示詞

### 合照一：陳志遠｜林雅雯｜張浩然

```
[第 1 節共用前綴]

[陳志遠 LEFT 段]

[林雅雯 CENTER 段]

[張浩然 RIGHT 段]
```

### 合照二：王建德｜偵探｜李無義

把共用前綴的 "three mature adult East Asian (Taiwanese) office characters" 改成
"three mature adult characters (two East Asian office men and one shadowed detective)"；
因為李無義要帶輕蔑嘴角、偵探看不到臉，把 "and the SAME expression: lips closed, no smile, neutral and guarded, slightly wary eyes."
換成 "Each one's expression follows his own description below."，並在王建德那段補上 "lips closed, no smile, neutral and guarded"。其餘照貼。

```
[第 1 節共用前綴（改上面那句）]

[王建德 LEFT 段]

[偵探 CENTER 段]

[李無義 RIGHT 段]
```

---

## 4. 裁切與輸出

| 角色 | 檔名 | JSON 位置 |
|---|---|---|
| 陳志遠 | `portrait-A.webp` | `roles[A].portrait` |
| 林雅雯 | `portrait-B.webp` | `roles[B].portrait` |
| 張浩然 | `portrait-C.webp` | `roles[C].portrait` |
| 王建德 | `portrait-D.webp` | `roles[D].portrait` |
| 偵探 | `portrait-DET.webp` | `roles[DET].portrait` |
| 李無義 | `portrait-victim.webp` | `victim.portrait` |

- 放在 `vue-app/public/script-murder/office-murder/`。
- 比例 **3:4**，頭頂留一點空間，臉大約在上方三分之一（圓形頭像會放大裁到臉）。
- 輸出 600×800 WebP，每張盡量 < 80KB。
- 原始合照存在 `docs/assets/script-murder/office-murder/`（同地圖的做法），之後要重裁不用重生。

## 5. 收圖檢查

- [ ] 沒有任何文字、亂碼字、商標、名牌。
- [ ] 四位嫌疑人的姿勢、角度、光線、表情強度一致，沒有人看起來特別可疑或特別無辜。
- [ ] 第 2 節每個角色的**禁止**項目都沒出現（特別是：林雅雯的臉、王建德的紙袋與識別證夾、陳志遠的袖口）。
- [ ] 沒有血、傷、杯子、包包。
- [ ] 跟封面、地圖放在一起畫風不突兀。
- [ ] 縮成 36px 圓形頭像時還認得出是誰（髮型、眼鏡、帽子這種大特徵要明顯）。

## 6. 出圖進度

| 檔案 | 狀態 | 備註 |
|---|---|---|
| 合照一（試稿，flash-lite） | ✅ 2026-12-24 | 太亮、太乾淨、偏日系，年紀太輕；改了前綴 |
| 合照一（正式，gpt-image-2.5-flare） | ✅ 2026-12-24 | 黑色電影感、三人表情一致、禁止項目都沒出現；原圖存成 `docs/assets/script-murder/office-murder/portraits-lineup-1.webp` |
| 合照二（正式，gpt-image-2.5-flare） | ✅ 2026-12-24 | 表情改成依各人描述（李無義帶輕蔑嘴角、偵探是剪影），其餘同前綴；原圖存成 `docs/assets/script-murder/office-murder/portraits-lineup-2.webp` |
| `portrait-A/B/C.webp` 裁切、填進 JSON | ✅ 2026-12-24 | 林雅雯的裁切框往右移，避開陳志遠的袖子 |
| `portrait-D/DET/victim.webp` 裁切、填進 JSON | ✅ 2026-12-24 | 王建德站在最左邊，裁切框只能貼齊左緣，頭看起來比其他人稍大 |
