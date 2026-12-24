// 浮層（選單、設定面板）打開時，點外面或按 Esc 就關閉
//   const open = ref(false)
//   const rootRef = ref(null)      // 包住按鈕與浮層的元素：點按鈕本身不算「外面」
//   useDismiss(open, rootRef)
// 只處理關閉的行為，外觀由各元件自己決定。
import { onMounted, onBeforeUnmount } from 'vue'

/**
 * @param {import('vue').Ref<boolean>} open
 * @param {import('vue').Ref<HTMLElement|null>} rootRef
 */
export function useDismiss(open, rootRef) {
  function onOutside(e) {
    if (open.value && rootRef.value && !rootRef.value.contains(e.target)) open.value = false
  }
  function onKey(e) { if (e.key === 'Escape') open.value = false }

  onMounted(() => {
    document.addEventListener('pointerdown', onOutside)
    document.addEventListener('keydown', onKey)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', onOutside)
    document.removeEventListener('keydown', onKey)
  })
}
