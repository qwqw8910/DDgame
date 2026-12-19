// ================================================================
//  重力跑者 — 確定性亂數（只用 32 位元整數運算，各 JS 引擎結果逐位元相同）
//  禁用 Math.random：同一個 seed 在前端、後端、測試裡都得到同一串數字。
// ================================================================

/** mulberry32：回傳一個產生 0 ~ 2^32-1 無號整數的函式 */
export function mulberry32(seed) {
  let a = seed >>> 0
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return (t ^ (t >>> 14)) >>> 0
  }
}

/** 把兩個整數混成一個 32 位元雜湊（例如 seed 與區塊序號） */
export function hash32(a, b = 0) {
  let h = (a >>> 0) ^ Math.imul(b >>> 0, 0x9E3779B1)
  h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B)
  h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35)
  return (h ^ (h >>> 16)) >>> 0
}

/** 0 ~ n-1 的整數（n 很小時偏差可忽略；重點是確定性） */
export function randInt(next, n) {
  return next() % n
}
