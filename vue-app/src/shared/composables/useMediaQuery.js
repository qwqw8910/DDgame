import { ref, onUnmounted } from 'vue'

// 畫面條件的反應式版本；元件卸載時自動取消監聽
//   const isDesktop = useMediaQuery('(min-width: 1024px)')
export function useMediaQuery(query) {
  const mq = typeof window !== 'undefined' ? window.matchMedia(query) : null
  const matches = ref(!!mq?.matches)
  const onChange = (e) => { matches.value = e.matches }
  mq?.addEventListener('change', onChange)
  onUnmounted(() => mq?.removeEventListener('change', onChange))
  return matches
}
