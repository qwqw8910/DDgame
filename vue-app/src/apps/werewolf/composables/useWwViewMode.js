// 月夜村莊 — 盤面模式：3D 營火 / 2D 座位格。預設 3D，使用者可手動切換（存在這台裝置）；
// 瀏覽器不支援 WebGL、或 three 分包載入失敗（含新版部署後舊分包 404）時，本次自動退回 2D。
import { ref, computed } from 'vue'

const KEY = 'ww-view-mode'
function load() {
    try { return localStorage.getItem(KEY) === '2d' ? '2d' : '3d' } catch { return '3d' }
}
const pref = ref(load())
const failure = ref('') // 本次自動退回 2D 的原因（重新整理後會再試一次）

let webgl = null
export function webglSupported() {
    if (webgl !== null) return webgl
    try {
        const cv = document.createElement('canvas')
        webgl = !!(window.WebGLRenderingContext && (cv.getContext('webgl2') || cv.getContext('webgl')))
    } catch { webgl = false }
    return webgl
}

export function useWwViewMode() {
    const supported = webglSupported()
    const use3d = computed(() => pref.value === '3d' && supported && !failure.value)
    function setPref(v) {
        pref.value = v === '2d' ? '2d' : '3d'
        failure.value = ''
        try { localStorage.setItem(KEY, pref.value) } catch { /* 略過 */ }
    }
    const toggle = () => setPref(use3d.value ? '2d' : '3d')
    const reportFailure = reason => { failure.value = reason || 'unknown' }
    return { use3d, pref, supported, failure, toggle, reportFailure }
}
