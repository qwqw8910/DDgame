// 甜點守衛戰 — 顯示用的格式化。同一個數字在右欄、結算、排行榜都要寫成一樣，所以全部走這裡。

/**
 * 大數字：< 1 萬寫原數字加千分位；≥ 1 萬用「萬」、≥ 1 億用「億」，小數一位、去尾 0。
 * 完整數字請另外放進 title（toLocaleString）。
 */
export function formatBig(n) {
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  const abs = Math.abs(v)
  if (abs >= 1e8) return `${+(v / 1e8).toFixed(1)}億`
  if (abs >= 1e4) return `${+(v / 1e4).toFixed(1)}萬`
  return Math.round(v).toLocaleString()
}

/** 秒數 → m:ss */
export function formatTime(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
