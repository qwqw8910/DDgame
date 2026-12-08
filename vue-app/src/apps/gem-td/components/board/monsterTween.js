// 蟲子補間（伺服器 5 幀 / 秒）：保留前後兩幀的位置，畫面每幀在中間內插。兩種盤面共用，每個元件實例一份。
export function createMonsterTween() {
  const tween = {
    prev: new Map(), // 怪物 id → 上一幀資料
    cur: new Map(), // 怪物 id → 這一幀資料
    facing: new Map(), // 怪物 id → 是否面向右（用於水平翻轉）
    at: 0,
    gap: 200,
    push(next, now) {
      tween.gap = Math.min(600, Math.max(80, now - tween.at))
      tween.at = now
      tween.prev = tween.cur
      tween.cur = next
    },
    reset() {
      tween.prev = new Map()
      tween.cur = new Map()
      tween.facing.clear()
    },
    progress: now => Math.min(1, (now - tween.at) / tween.gap),
    pos(id, m, t) {
      const prev = tween.prev.get(id)
      if (!prev) return m
      return { x: prev.x + (m.x - prev.x) * t, y: prev.y + (m.y - prev.y) * t }
    },
  }
  return tween
}
