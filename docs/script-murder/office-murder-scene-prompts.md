# 《辦公室謀殺案》每幕主視覺與真相插畫：出圖紀錄

> 含真相內容。畫風前綴沿用 [office-murder-portrait-prompts.md](office-murder-portrait-prompts.md) 第 1 節的前半段（畫風與色調，不含合照構圖）。
> 2026-12-24 出圖，共 4 次：兩張分鏡各用 `gemini-3.1-flash-lite-image` 試稿 1 次、`gpt-image-2.5-flare` 正式 1 次。

| 分鏡原圖（`docs/assets/script-murder/office-murder/`） | 格 | 內容 | 裁切後（`vue-app/public/script-murder/office-murder/`） |
|---|---|---|---|
| `acts-storyboard.webp`（2×2） | 左上 | 現場辦公桌、碎成幾塊的石頭擺件、粉筆輪廓、空白紙張 | `act-1.webp` |
| | 右上 | 毒物化驗台：試管、顯微鏡 | `act-2.webp` |
| | 左下 | 燈箱上兩張頭部 X 光片，沒有標傷口 | `act-3.webp` |
| | 右下 | 空的解剖室 | `act-4.webp` |
| `finale-storyboard.webp`（上下兩格） | 上 | 門口的人影剪影 | `finale-1.webp`（兇手；v4 起真兇是林雅雯，這張男性剪影先沿用，之後要重畫） |
| | 下 | 牆上的影子：一人把癱軟的人從椅子放到地上 | `finale-2.webp`（真相） |

## 規則

- 主視覺在換幕過場就會出現，比本幕道具公布還早，所以只能畫**開場旁白**講到的東西。
- 每次都要寫進提示詞：沒有文字、血、污漬、人臉、杯子、藥瓶、袋子、信封、手機。
- 第一幕原圖的桌面痕跡和紙上的深色斑點會變成多出來的線索，已在本機修掉；`acts-storyboard.webp` 是修過的版本。

## 結局短片、搜證地點、自我介紹（2026-12-25，本機 ComfyUI）

模型 FLUX.2 klein 4B，附參考圖生成，4 步、cfg 1、1344×768。不花 Figma 點數。原圖在 `docs/assets/script-murder/office-murder/`，裁成 1280×720 後放 `vue-app/public/script-murder/office-murder/`，檔名相同。

| 檔案 | 內容 | 參考圖 | 種子 |
|---|---|---|---|
| `film-1650` | 風衣袖子的手放下保溫杯 | `finale-2` → 修掉蒸氣 | 13 → 112 |
| `film-1735` | 舉起月牙形擺件的手臂與牆上的影子 | `finale-2` → 補滿右側 → 加 `act-1` 換成月牙形 | 121 → 412 → 544 |
| `film-1755` | 桌上，一隻手抓著無力的右手，用食指寫字，旁邊是碎石（木頭上不畫字） | `finale-2` → 改俯視 → 左右翻轉重畫 → 主體左移、補滿右側 | 32 → 131 → 421 → 552 → 701 |
| `film-1830` | 黑暗中被抓住的手腕，被抓的是王建德的灰褐色袖子 | `film-1755` 的俯視版 → 換袖子顏色 → 修手指 | 433 → 624 → 712 |
| `film-1845` | 垂在地毯上的手 | `finale-2` | 342 |
| `act-0` | 偵訊室：一張桌子、五張空椅子 | `act-1` | 262 |
| `loc-pantry`／`locker`／`stairs4f` | 空的房間 | `act-1` | 221／232／252 |
| `loc-archive` | 檔案室，桌上關著的急救箱 | `act-1` → 加急救箱 | 202 → 532 |
| `loc-meeting` | 會議室，左右各五張椅子 | `act-1` | 612 |
| `loc-toilet` | 廁所，毛巾架上一條乾淨的毛巾 | `act-1` → 修掉地上的水漬 → 加毛巾 | 211 → 311 → 521 |
| `loc-cabinet` | 文件櫃的抽屜，不拍到櫃子頂端 | `cover` | 361 |
| `loc-body` | 地毯上的粉筆輪廓 | `act-1` 右下角放大重畫 | 442 |
| `loc-bag` | 偵訊室桌上關著的米色提包 | `act-0` | 381 |
| `loc-desk` | 辦公桌，碎掉的擺件 | `act-1` 的桌子 → 拿掉完整的月牙 | 502 → 602 |
| `map-3f`（局部） | 去掉粉筆輪廓旁的血跡（第一版用刀殺人留下的），只貼回那一小塊 | `map-3f` | 571 |
| `map-2f`（局部） | 廁所的毛巾從磚紅改成米白，才看得出「淡紅色血跡」；直接調色，沒有生圖 | — | — |
| `map-3f`、`loc-body`、`act-1`（局部） | 粉筆輪廓轉向：死者是被人從腋下往後拖的，頭要離椅子最遠。平面圖的輪廓轉 180 度；兩張場景圖修掉舊輪廓，再把平面圖的輪廓照地板透視貼上（2026-12-26，用 OpenCV，沒有生圖）。`docs/assets/` 的原圖沒有改 | — | — |

共用的畫風後綴：

```
Same art style, palette, film grain and lighting as the reference image: moody cinematic noir illustration, flat shapes,
soft painterly shading, dark low-key lighting, deep navy and slate shadows, a few warm orange accents. No people, no text,
no letters, no signs, no logos, no watermark. No blood, no stains, no cups, no bottles, no phone, no envelopes.
```

### 規則

- **地點場景圖開局就送給所有人**，只能畫空的房間。線索卡寫到的東西（毛巾、藥屑、急救箱、面紙、識別證夾、紙袋、手機、拖痕）一律不畫，水漬、奇怪的反光這種會被當成線索的也要修掉。例外：平面圖上本來就看得到的（檔案室關著的急救箱、廁所的毛巾、桌上碎掉的擺件）可以畫，但要是乾淨、沒有異狀的樣子。
- 短片的道具要和物證一致：林雅雯放的是**保溫杯**，不是咖啡杯。
- 短片插畫的主體放左半邊，不要叫模型「右邊留黑」，會畫出一條生硬的黑色直條。
- 兩隻手的動作容易畫成握手：改成俯視、寫明「不是握手」，再拿成功的那張當參考圖改場景。
- 數量要精確的東西（四份檔案、十張椅子、五根手指）模型常畫錯，收圖時要數。
- 要大改構圖時不要拿原圖當參考，模型會照抄（會議室的四張椅子怎麼寫都不變），改回只給畫風參考圖。
