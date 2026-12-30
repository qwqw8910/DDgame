import { computed } from 'vue'
import { useNow } from '@/shared/composables/useNow.js'

// 以伺服器時間倒數；state.clock 是和伺服器的時差
export function useRoomClock(state) {
  const now = useNow(100)
  const serverNow = computed(() => now.value + state.clock)
  const msUntil = at => Math.max(0, (at || 0) - serverNow.value)
  const secondsLeft = computed(() => Math.ceil(msUntil(state.view?.endsAt) / 1000))
  return { serverNow, msUntil, secondsLeft }
}
