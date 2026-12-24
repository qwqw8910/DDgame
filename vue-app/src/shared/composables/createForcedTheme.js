import { onMounted, onUnmounted } from 'vue'

// 某個 App 固定用自己的主題：進頁面時套用，離開時還原使用者原本的全站主題（不動 localStorage）
//
//   export const useMyTheme = createForcedTheme({ app: 'my-app' })   // 頁面 setup 裡呼叫 useMyTheme()
//   CSS：html[data-app="my-app"] { --color-canvas: …; }
//
// 用計數器處理換頁時新頁先掛載、舊頁後卸載的順序，避免主題被提早拿掉。
/**
 * @param {object} spec
 * @param {string} spec.app              寫進 <html data-app>，給主題 CSS 當選擇器
 * @param {string} [spec.theme='mygame'] 底層的 data-theme（mygame＝深色）
 */
export function createForcedTheme({ app, theme = 'mygame' }) {
  let users = 0
  let previous = null
  return function useForcedTheme() {
    onMounted(() => {
      const html = document.documentElement
      if (users++ === 0) previous = html.getAttribute('data-theme')
      html.setAttribute('data-theme', theme)
      html.setAttribute('data-app', app)
    })
    onUnmounted(() => {
      if (--users > 0) return
      const html = document.documentElement
      if (html.getAttribute('data-app') === app) html.removeAttribute('data-app')
      if (previous) html.setAttribute('data-theme', previous)
      previous = null
    })
  }
}
