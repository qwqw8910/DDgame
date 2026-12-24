# 《辦公室謀殺案》每幕主視覺與真相插畫：出圖紀錄

> 含真相內容。畫風前綴沿用 [office-murder-portrait-prompts.md](office-murder-portrait-prompts.md) 第 1 節的前半段（畫風與色調，不含合照構圖）。
> 2026-12-24 出圖，共 4 次：兩張分鏡各用 `gemini-3.1-flash-lite-image` 試稿 1 次、`gpt-image-2.5-flare` 正式 1 次。

| 分鏡原圖（`docs/assets/script-murder/office-murder/`） | 格 | 內容 | 裁切後（`vue-app/public/script-murder/office-murder/`） |
|---|---|---|---|
| `acts-storyboard.webp`（2×2） | 左上 | 現場辦公桌、碎成幾塊的石頭擺件、粉筆輪廓、空白紙張 | `act-1.webp` |
| | 右上 | 毒物化驗台：試管、顯微鏡 | `act-2.webp` |
| | 左下 | 燈箱上兩張頭部 X 光片，沒有標傷口 | `act-3.webp` |
| | 右下 | 空的解剖室 | `act-4.webp` |
| `finale-storyboard.webp`（上下兩格） | 上 | 門口的人影剪影 | `finale-1.webp`（兇手） |
| | 下 | 牆上的影子：一人把癱軟的人從椅子放到地上 | `finale-2.webp`（真相） |

## 規則

- 主視覺在換幕過場就會出現，比本幕道具公布還早，所以只能畫**開場旁白**講到的東西。
- 每次都要寫進提示詞：沒有文字、血、污漬、人臉、杯子、藥瓶、袋子、信封、手機。
- 第一幕原圖的桌面痕跡和紙上的深色斑點會變成多出來的線索，已在本機修掉；`acts-storyboard.webp` 是修過的版本。
