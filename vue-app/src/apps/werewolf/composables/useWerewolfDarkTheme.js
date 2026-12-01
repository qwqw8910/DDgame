import { onMounted, onUnmounted } from 'vue'

// 月夜村莊房間固定深色（夜晚畫面需要暗色底）：進頁面時強制 dark，離開時還原使用者原本的全站主題（不動 localStorage）
export function useWerewolfDarkTheme() {
  let previous = null
  onMounted(() => {
    const html = document.documentElement
    previous = html.getAttribute('data-theme')
    html.setAttribute('data-theme', 'mygame')
  })
  onUnmounted(() => {
    if (previous) document.documentElement.setAttribute('data-theme', previous)
  })
}
