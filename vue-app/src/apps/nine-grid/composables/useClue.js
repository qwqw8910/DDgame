import { shallowRef, watch } from 'vue'
import { photoSheet } from '../engine/photo.js'

// 畫外圍的人看得到的原圖：和自己那張紙同一個範圍，哪裡露出來由 piece.clue 決定。
// source() → { src, piece }；src 是空的 = 照片還在下載，或這一塊不給看。沒載好之前是 null
export function useClue(source) {
  const clue = shallowRef(null)
  watch([() => source().src, () => source().piece], async ([src, piece], _old, onCleanup) => {
    let stale = false
    onCleanup(() => { stale = true })
    clue.value = null
    if (!src || !piece?.clue) return
    const sheet = await photoSheet(src, piece.frame).catch(() => null)
    if (sheet && !stale) clue.value = { sheet }
  }, { immediate: true })
  return clue
}
