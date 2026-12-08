// 電腦版右欄：內容超出高度時整欄接收滑鼠（否則滾輪落在卡片間的空隙會變成縮放地圖），還沒捲到底時顯示「往下還有」。
// 純搬移自 GemTdRoomPage：行為不變。
import { ref, watch, nextTick, onUnmounted } from 'vue'

export function useGemSideScroll() {
  const sideEl = ref(null)
  const sideScroll = ref({ can: false, more: false })

  function measureSide() {
    const el = sideEl.value
    if (!el) return
    const can = el.scrollHeight > el.clientHeight + 2
    const more = can && el.scrollTop + el.clientHeight < el.scrollHeight - 24
    if (can !== sideScroll.value.can || more !== sideScroll.value.more) sideScroll.value = { can, more }
  }

  let observer = null
  watch(sideEl, (el) => {
    observer?.disconnect()
    observer = null
    if (!el) return
    observer = new MutationObserver(() => nextTick(measureSide))
    observer.observe(el, { childList: true, subtree: true, characterData: true })
    nextTick(measureSide)
  })
  window.addEventListener('resize', measureSide)
  onUnmounted(() => {
    observer?.disconnect()
    window.removeEventListener('resize', measureSide)
  })

  return { sideEl, sideScroll, measureSide }
}
