// 看過的題目 id（localStorage）：房主開局時送給伺服器，下次不會抽到同一題
const SEEN_KEY = 'cs:seenWordIds'
const SEEN_MAX = 500

export function loadSeenWordIds() {
  try {
    const arr = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]')
    return Array.isArray(arr) ? arr.filter(Number.isInteger) : []
  } catch { return [] }
}

export function rememberWordId(id) {
  if (!Number.isInteger(id)) return
  try {
    const ids = loadSeenWordIds().filter(x => x !== id)
    ids.push(id)
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-SEEN_MAX)))
  } catch { /* 無痕模式等無法寫入時忽略 */ }
}
