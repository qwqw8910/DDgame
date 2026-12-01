# 月夜村莊：生圖提示詞與接圖作業(交接文件)

> 給負責生圖與接圖的 AI。規格背景見 [werewolf-spec.md](werewolf-spec.md) 第十章,本文件是「可直接照做」的版本。
> 目標:用 GPT Image 2(免費版,張數有限)生成 **6 張拼圖**,用 Python 切開、去背、轉 WebP,放進專案並接到 `assets.js`。
> 現況:遊戲系統已完成(PR #99),圖片位置目前全用 emoji 佔位,`vue-app/src/apps/werewolf/data/assets.js` 的 `img` 都是 `false`。

---

## 0. 作業順序(額度不夠時做到哪接到哪)

| 順序 | 代號 | 內容 | 一張產出 | 比例 |
| --- | --- | --- | --- | --- |
| 1 | **G1** | 牌背 + 6 角色牌 + 白痴(預留) | 8 張牌 | 4:3 |
| 2 | **G2** | 圖示 A:階段與行動 | 9 個圖示 | 1:1 |
| 3 | **G3** | 圖示 B:狀態與結果 | 9 個圖示 | 1:1 |
| 4 | **G4** | 白天 / 夜晚背景 + 兩張勝利橫幅 | 4 張背景 | 3:2 |
| 5 | **G5** | 大廳橫幅 | 1 張 | 約 2.35:1(寬幅) |
| 6 | **G6** | 座位頭像 | 12 個頭像 | 4:3 |

- **G1 先做並確認風格**,之後每張都附 G1 當風格參考圖(免費版若不能附圖,就在提示詞開頭加一句:`Same style as a dark painterly moonlit tarot-card set.`)。
- 沒生成的素材不會壞:`img: false` 時元件會自動退回 emoji。
- 每張拿到後先檢查(見第 3 節),不合格就用同一提示詞重生,不要硬切。

---

## 1. 美術規格

延續山中別館的風格:暗色繪畫質感、無臉剪影、暗紅邊緣光、版畫顆粒;場景換成「中世紀歐洲山村 + 滿月 + 森林」。

| 項目 | 規格 |
| --- | --- |
| 主色 | 深夜藍 `#0F1B2D`、墨黑 `#0B0F17`、月光銀白 `#E8ECF2` |
| 強調色 | 血紅 `#B3202A`(狼人 / 危險)、燈火琥珀 `#F2A93B`(村民 / 白天) |
| 質感 | 厚塗筆觸 + 輕微版畫顆粒,不寫實 |
| 人物 | 剪影化、臉在陰影中,**不要寫實人臉** |
| 禁止 | 文字、數字、浮水印、商標、血腥肢解;不模仿任何現有商業狼人殺卡牌;提示詞不出現任何品牌 / 作品 / 藝術家名稱 |

---

## 2. 完整提示詞(每段可直接整段貼上)

### G1:角色牌拼圖(`sheet-cards.png`,4 欄 × 2 列,炭灰底,不去背)

```
Dark painterly illustration with subtle woodblock-print grain texture, moody moonlit medieval European village atmosphere, limited palette of deep night blue (#0F1B2D), ink black (#0B0F17), moonlight silver (#E8ECF2), accented with blood crimson (#B3202A) and warm lantern amber (#F2A93B). Strong single-direction rim light, faces in shadow, faceless silhouette style, brush-stroke texture, cinematic but not photorealistic. No text, no letters, no numbers, no watermark, no logo, no gore.

Layout: a perfect 4 columns by 2 rows grid on a 4:3 landscape canvas, eight separate portrait playing cards (each card 2:3 ratio), one card per cell, reading order left-to-right then top-to-bottom. Each card fills about 92% of its cell with an equal thin gap on all sides. Cards must NOT touch, overlap, or cross cell borders. No grid lines, no dividers, no numbers, no labels. All eight cards the same size and the same painterly style as one matching card set. Each card has a thin dim-silver ornamental border. Flat dark neutral charcoal (#1A1A1A) background between cards.

Eight character cards of one set, faceless silhouette style, front-facing, centered.
Cell 1 (top-left): CARD BACK. A large pale full moon centered, a lone wolf silhouette howling on a small hill, pine forest silhouettes along the bottom, deep night blue with crimson glow at the moon's edge. Symmetrical, no character.
Cell 2 (top, 2nd): WEREWOLF. A tall faceless figure in a tattered dark hooded cloak, two faint glowing amber eyes under the hood, one clawed hand raised, grey fur at the cuffs, moonlit forest clearing, crimson rim light.
Cell 3 (top, 3rd): VILLAGER. A faceless villager in a simple peasant tunic holding a small oil lantern with warm amber light, dark village path, cottages with lit windows blurred behind, warm amber rim light.
Cell 4 (top-right): SEER. A faceless seer in a deep indigo hooded robe, both hands cupped around a glowing crystal ball casting silver-blue light on the hood, tiny stars and faint rune marks floating around.
Cell 5 (bottom-left): WITCH. A faceless witch in a wide pointed hat, deep violet and black, holding two small glass potion bottles, one glowing green, one glowing crimson, a candle-lit cauldron faintly visible below.
Cell 6 (bottom, 2nd): HUNTER. A faceless hunter in a worn dark-green hooded cloak and leather bracers holding an old flintlock rifle diagonally, pine forest and misty moon behind, amber rim light.
Cell 7 (bottom, 3rd): GUARD. A faceless guardian in dark steel half-plate armor over a dark blue tabard, holding a large kite shield with a plain worn crest planted in front, stone village gate and torch fire behind, amber torchlight.
Cell 8 (bottom-right): IDIOT (reserved for later). A faceless jester in a muted two-tone hood with three drooping bell tips, one hand scratching its head, a lopsided lantern, dusk village square behind, soft amber rim light.
```

| 格 | 輸出檔(放 `vue-app/public/werewolf/`) | 目標尺寸 |
| --- | --- | --- |
| 1 | `cards/card-back.webp` | 424×636 |
| 2 | `roles/wolf.webp` | 424×636 |
| 3 | `roles/villager.webp` | 424×636 |
| 4 | `roles/seer.webp` | 424×636 |
| 5 | `roles/witch.webp` | 424×636 |
| 6 | `roles/hunter.webp` | 424×636 |
| 7 | `roles/guard.webp` | 424×636 |
| 8 | `roles/idiot.webp`(目前沒用到,先存) | 424×636 |

> 注意檔名:狼人的角色 id 是 `wolf`(不是 werewolf)。

### G2:圖示 A(`sheet-a.png`,3×3,洋紅底)

```
Dark painterly illustration with subtle woodblock-print grain texture, moody moonlit medieval European village atmosphere, limited palette of deep night blue (#0F1B2D), ink black (#0B0F17), moonlight silver (#E8ECF2), accented with blood crimson (#B3202A) and warm lantern amber (#F2A93B). Strong single-direction rim light, brush-stroke texture, cinematic but not photorealistic. No text, no letters, no numbers, no watermark, no logo, no gore.

Layout: a perfect 3 by 3 grid on a square 1:1 canvas, nine separate objects, one object centered in each cell, reading order left-to-right then top-to-bottom. Each object occupies about 70% of its cell with equal empty margin on all sides. Objects must NOT touch, overlap, or cross cell borders. No grid lines, no dividers, no frames, no numbers, no labels. All nine objects the same size and the same style as one matching set.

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

Flat solid pure magenta (#FF00FF) background everywhere, no gradient, no texture, no shadow on the background. Do not use magenta on any object.
```

| 格 | 輸出檔(`icons/`) | 對應 `ICON_ASSETS` id |
| --- | --- | --- |
| 1 | `night.webp` | `night` |
| 2 | `day.webp` | `day` |
| 3 | `wolfAttack.webp` | `wolfAttack` |
| 4 | `antidote.webp` | `antidote` |
| 5 | `poison.webp` | `poison` |
| 6 | `guard.webp` | `guard` |
| 7 | `seerCheck.webp` | `seerCheck` |
| 8 | `hunterShot.webp` | `hunterShot` |
| 9 | `vote.webp` | `vote` |

### G3:圖示 B(`sheet-b.png`,3×3,洋紅底;附 G2 當風格參考)

```
Dark painterly illustration with subtle woodblock-print grain texture, moody moonlit medieval European village atmosphere, limited palette of deep night blue (#0F1B2D), ink black (#0B0F17), moonlight silver (#E8ECF2), accented with blood crimson (#B3202A) and warm lantern amber (#F2A93B). Strong single-direction rim light, brush-stroke texture, cinematic but not photorealistic. No text, no letters, no numbers, no watermark, no logo, no gore.

Layout: a perfect 3 by 3 grid on a square 1:1 canvas, nine separate objects, one object centered in each cell, reading order left-to-right then top-to-bottom. Each object occupies about 70% of its cell with equal empty margin on all sides. Objects must NOT touch, overlap, or cross cell borders. No grid lines, no dividers, no frames, no numbers, no labels. All nine objects the same size and the same style as one matching set.

Nine game UI icons, each a simple bold emblem readable at small size, same style as the reference sheet.
Cell 1 (top-left): a small weathered tombstone with a single wilted flower, dead player icon.
Cell 2 (top-center): a speech bubble with three small dots, speaking player icon.
Cell 3 (top-right): a ballot box with a slot and a small paper entering it, ballot icon.
Cell 4 (middle-left): a pair of closed sleepy eyes with tiny stars, sleeping icon.
Cell 5 (center): a small pillar candle with a warm flame, last words icon.
Cell 6 (middle-right): a muted microphone with a diagonal slash, mute microphone icon.
Cell 7 (bottom-left): a plain silver five-pointed star badge with no text, sheriff icon.
Cell 8 (bottom-center): a broken chain link, disconnected player icon.
Cell 9 (bottom-right): a small crown with three points in tarnished gold, winner icon.

Flat solid pure magenta (#FF00FF) background everywhere, no gradient, no texture, no shadow on the background. Do not use magenta on any object.
```

| 格 | 輸出檔(`icons/`) | 對應 `ICON_ASSETS` id |
| --- | --- | --- |
| 1 | `dead.webp` | `dead` |
| 2 | `speaking.webp` | `speaking` |
| 3 | `ballot.webp` | `ballot` |
| 4 | `sleep.webp` | `sleep` |
| 5 | `lastwords.webp` | `lastwords` |
| 6 | `mute.webp` | `mute` |
| 7 | `sheriff.webp`(預留,目前沒用到) | — |
| 8 | `offline.webp` | `offline` |
| 9 | `winner.webp` | `winner` |

### G4:背景拼圖(`sheet-bg.png`,2×2,不去背)

```
Dark painterly illustration with subtle woodblock-print grain texture, moody moonlit medieval European village atmosphere, limited palette of deep night blue (#0F1B2D), ink black (#0B0F17), moonlight silver (#E8ECF2), accented with blood crimson (#B3202A) and warm lantern amber (#F2A93B). Brush-stroke texture, cinematic but not photorealistic. No text, no letters, no numbers, no watermark, no logo, no gore.

Layout: a perfect 2 columns by 2 rows grid on a 3:2 landscape canvas, four separate landscape scene illustrations, each filling its entire cell edge to edge, separated by a thin 8px pure black gap. No frames, no labels. All four share the same painterly woodblock-grain style and the same village.
Cell 1 (top-left): DAY BACKGROUND. Medieval mountain village square at golden late afternoon, low warm amber sunlight, wooden cottages and a stone well, pine ridge on the horizon. Very low contrast and slightly blurred, no characters, large calm empty center.
Cell 2 (top-right): NIGHT BACKGROUND. The same village at deep night, a huge pale full moon, dark pine ridge, a few faint amber windows, thin ground mist, distant wolf silhouette on a hill. Very low contrast and slightly blurred, large calm empty center.
Cell 3 (bottom-left): GOOD WINS BANNER. Dawn breaking over the village, silhouettes of villagers standing together holding lanterns, golden light behind the roofs, the moon fading. Warm amber and soft blue, hopeful.
Cell 4 (bottom-right): WOLVES WIN BANNER. Deserted village square under a blood-crimson full moon, a pack of wolf silhouettes on a rooftop and the hill, empty lanterns on the ground. Deep navy and crimson, ominous, not gory.
```

| 格 | 輸出檔(`bg/`) | 目標寬度 |
| --- | --- | --- |
| 1 | `day.webp` | 1280 |
| 2 | `night.webp` | 1280 |
| 3 | `win-good.webp` | 1000 |
| 4 | `win-wolf.webp` | 1000 |

### G5:大廳橫幅(`lobby-banner`,單張)

```
Dark painterly illustration with subtle woodblock-print grain texture, moody moonlit medieval European village atmosphere, limited palette of deep night blue (#0F1B2D), ink black (#0B0F17), moonlight silver (#E8ECF2), accented with blood crimson (#B3202A) and warm lantern amber (#F2A93B). Brush-stroke texture, cinematic but not photorealistic. No text, no letters, no numbers, no watermark, no logo, no gore.

Ultra-wide cinematic banner, about 2.35:1. A moonlit forest village seen from a hillside, a giant pale moon on the right, layered dark pine forest in fog, a small cluster of cottages with faint amber lights on the left, a solitary wolf silhouette on a distant ridge. Dark navy and grey woodblock-print look, strong grain, darker toward the bottom so text can sit on the lower part. No characters in the foreground.
```

輸出:`bg/lobby-banner.webp`,寬 2560、檔案 < 350KB。若額度不夠,可由 G4 的 `night.webp` 裁成寬幅暫代。

### G6:座位頭像(`sheet-avatars.png`,4 欄 × 3 列,洋紅底)

```
Dark painterly illustration with subtle woodblock-print grain texture, moody moonlit medieval European village atmosphere, limited palette of deep night blue (#0F1B2D), ink black (#0B0F17), moonlight silver (#E8ECF2), warm lantern amber (#F2A93B). Faceless silhouette style, brush-stroke texture. No text, no letters, no numbers, no watermark, no logo, no gore.

Twelve round portrait emblems of faceless villagers, each wearing a different simple silhouette style: a hooded cloak, a straw hat, a headscarf, a knit cap, a blacksmith leather cap, a baker's cap, a fisherman's hat, a shepherd's hood, a hat with a feather, a wide brim hat, a kerchief, a plain bare silhouette. Each emblem has a different muted accent color ring (amber, teal, plum, olive, rust, slate, ochre, sage, burgundy, steel blue, dusty rose, sand). All twelve the same size and the same style.
Layout: a perfect 4 columns by 3 rows grid on a 4:3 canvas, one emblem centered in each cell about 70% of the cell size, reading order left-to-right then top-to-bottom, no grid lines, no labels.

Flat solid pure magenta (#FF00FF) background everywhere, no gradient, no texture, no shadow on the background. Do not use magenta on any object.
```

輸出:`avatars/avatar-01.webp` … `avatar-12.webp`(依閱讀順序),192×192,帶透明。

---

## 3. 切圖與品質檢查

1. 把原圖存到 `docs/assets/werewolf-source/`(對照 `docs/assets/mountain-lodge-source/`)。
2. Python + Pillow 依列欄等分裁切,每格往內縮 1–2% 去邊;G4 的黑色間隙與 G1 的炭灰間隙要自動偵測修正格線。
3. 洋紅底(G2、G3、G6):用色彩距離去背並輕微羽化;**在深色與淺色背景上各預覽一次**,有洋紅殘邊就調整閾值或請使用者重生。
4. 縮放:牌 424×636、圖示 128×128、頭像 192×192、背景依上表;轉 WebP(牌 / 背景品質約 82,圖示帶 alpha),單檔盡量 < 120KB。
5. 輸出一張**接觸表**(所有切出的圖拼在一起)給使用者確認「格子對應有沒有搞錯、有沒有漏格」。
6. 驗收:6 張角色牌風格一致;手機座位格(約 100px 寬)裡圖示仍看得出是什麼;總量約 1.2MB 內。

---

## 4. 接圖(改程式)

素材放 `vue-app/public/werewolf/{cards,roles,icons,bg,avatars}/`,然後:

| 項目 | 做法 |
| --- | --- |
| 角色、圖示 | 在 `vue-app/src/apps/werewolf/data/assets.js` 把已有檔案的項目 `img: false` 改成 `true`(`roleImg` / `iconImg` 已會組出 `roles/<id>.webp`、`icons/<id>.webp`)。**只改有生成的**,沒生成的保持 `false` |
| 牌背 | `CARD_BACK.img` 設為 `true`,並在 `components/RoleCard.vue` 的「未翻開」分支用 `CARD_BACK.src` 顯示圖片(目前是 🌕 emoji) |
| 座位頭像 | `components/WolfSeat.vue` 目前用 emoji 陣列 `AVATARS`;有 `avatars/avatar-NN.webp` 時改用圖片(依 `avatarIndex`,`NN` 從 01 起) |
| 日夜背景 | `pages/WerewolfRoomPage.vue` 根節點目前只用純色(`bg-canvas` / `bg-[#070b14]`);有 `bg/day.webp`、`bg/night.webp` 時以低不透明度(約 15–25%)疊在底下,**不能影響文字對比**,且保持滿版不捲動 |
| 勝利橫幅 | 結算卡片(`phase === 'finished'`)目前用 🌅 / 🌕 emoji,有 `win-good` / `win-wolf` 時改為橫幅圖 |
| 大廳橫幅 | 入口頁用共用的 `RoomEntry.vue`(其他遊戲共用,**不要為了這張圖改共用元件**);若要放,請先問使用者要不要在 `WerewolfLobbyPage.vue` 外層加,否則只存檔備用 |

規範:不用 `<style scoped>`(用 Tailwind);內容文字不低於 16px;可點元素不小於 44×44px;不要把圖片路徑或 emoji 直接寫進元件,一律走 `data/assets.js`。

改完後在 `vue-app/` 跑 `npx vite build`;並更新 `docs/werewolf-spec.md` 第十四章,寫明做了哪些素材、哪些還是 emoji。沒有親眼在瀏覽器看過的部分要如實寫「未驗證」。
