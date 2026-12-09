// 繪圖迴圈的防護：任何一個 draw 函式丟例外（例如 frame 裡出現型錄沒有的怪物 type），
// 不能讓之後每一幀都跟著丟（console 被洗版、地圖停在半張）。
// 出錯時呼叫 onError 復原狀態（重設補間、標記重畫），並用時間戳節流：5 秒最多 console.error 一次。
const LOG_EVERY_MS = 5000

export function createDrawGuard(onError) {
  let lastLog = 0
  return function guard(fn, now = Date.now()) {
    try {
      fn()
    } catch (err) {
      onError?.(err)
      if (now - lastLog >= LOG_EVERY_MS) {
        lastLog = now
        console.error('[GemTD] draw error', err)
      }
    }
  }
}
