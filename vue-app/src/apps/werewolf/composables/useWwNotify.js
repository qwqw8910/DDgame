// 月夜村莊 — 瀏覽器通知（選配）：玩家切到別的視窗（例如 Discord）時，輪到自己會跳出提醒。
// 預設關閉；要使用者主動開啟並授權。只在分頁不在前景時才通知，且內容不含任何隱藏資訊。
import { ref } from 'vue'

const KEY = 'ww-notify'
const supported = typeof window !== 'undefined' && 'Notification' in window
const on = ref(false)
try { on.value = supported && localStorage.getItem(KEY) === '1' && Notification.permission === 'granted' } catch { /* 略過 */ }

function save() {
    try { localStorage.setItem(KEY, on.value ? '1' : '0') } catch { /* 略過 */ }
}

async function toggle() {
    if (!supported) return
    if (on.value) { on.value = false; save(); return }
    let perm = Notification.permission
    if (perm === 'default') perm = await Notification.requestPermission()
    on.value = perm === 'granted'
    save()
}

function notify(title, body = '') {
    if (!on.value || !supported || Notification.permission !== 'granted') return
    if (typeof document !== 'undefined' && !document.hidden) return
    try {
        const n = new Notification(title, { body, tag: 'ww-turn', silent: false })
        n.onclick = () => { window.focus(); n.close() }
        setTimeout(() => n.close(), 8000)
    } catch { /* 部分瀏覽器（如手機）不支援建構式通知 */ }
}

export function useWwNotify() {
    return { notifySupported: supported, notifyOn: on, toggleNotify: toggle, notify }
}
