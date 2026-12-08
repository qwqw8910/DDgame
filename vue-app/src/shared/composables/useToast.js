// 頁面層級的 toast：搭配 <AppToast :toast="toast" />
//   const { toast, showToast } = useToast()
//   showToast('邀請連結已複製', 'success')   // type: '' | 'success' | 'error' | 'info'
// 計時器在元件卸載時自動清除。
import { ref, onUnmounted } from 'vue'

export function useToast(defaultDuration = 3000) {
  const toast = ref({ show: false, msg: '', type: '' })
  let timer = null

  function showToast(msg, type = '', duration = defaultDuration) {
    toast.value = { show: true, msg, type }
    clearTimeout(timer)
    timer = setTimeout(() => { toast.value.show = false }, duration)
  }

  onUnmounted(() => clearTimeout(timer))

  return { toast, showToast }
}
