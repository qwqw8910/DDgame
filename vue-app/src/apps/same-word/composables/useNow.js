// 倒數用的現在時間，每 250ms 更新
import { ref, onUnmounted } from 'vue'

export function useNow() {
  const now = ref(Date.now())
  const tick = setInterval(() => { now.value = Date.now() }, 250)
  onUnmounted(() => clearInterval(tick))
  return now
}
