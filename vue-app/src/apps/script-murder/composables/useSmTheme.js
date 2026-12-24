import { onMounted, onUnmounted } from 'vue'
import '../styles/sm-theme.css'

// 劇本殺固定用黑色電影風主題：進頁面時強制深色並掛 data-app="script-murder"（觸發 sm-theme.css 的配色覆蓋），
// 離開時還原使用者原本的全站主題（不動 localStorage），同山中別館的 useLodgeDarkTheme。
// 入口頁與房間頁都會用；用計數器處理換頁時新頁先掛載、舊頁後卸載的順序，避免主題被提早拿掉
let users = 0
let previousTheme = null

export function useSmTheme() {
    onMounted(() => {
        const html = document.documentElement
        if (users++ === 0) previousTheme = html.getAttribute('data-theme')
        html.setAttribute('data-theme', 'mygame')
        html.setAttribute('data-app', 'script-murder')
    })
    onUnmounted(() => {
        if (--users > 0) return
        const html = document.documentElement
        if (html.getAttribute('data-app') === 'script-murder') html.removeAttribute('data-app')
        if (previousTheme) html.setAttribute('data-theme', previousTheme)
        previousTheme = null
    })
}
