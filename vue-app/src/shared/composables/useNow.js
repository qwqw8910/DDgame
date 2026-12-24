import { ref, onMounted, onUnmounted } from 'vue'

// 每隔 interval 毫秒更新的目前時間（倒數計時用）；元件卸載時自動停止
export function useNow(interval = 1000) {
  const now = ref(Date.now())
  let timer = null
  onMounted(() => { timer = setInterval(() => { now.value = Date.now() }, interval) })
  onUnmounted(() => clearInterval(timer))
  return now
}
