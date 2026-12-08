// ================================================================
//  甜點守衛戰 — 視窗與使用者偏好（matchMedia 集中在這裡）
//  模組層級單例：第一個使用者掛載時建立 listener，最後一個卸載時移除。
//   isWide  寬版：電腦（≥1024px）和直放的平板（≥640px、高比寬長），跟 main.css 的寬版 media query 一致
//   isLg    ≥1024px：地圖旁有左右欄，數值預覽放得進操作列
//   isPhone 手機（<640px，同 Tailwind 的 max-sm）
//   prefersReducedMotion  使用者要求減少動態
//   canHover  有滑鼠且可懸停（猜是電腦；快捷鍵提示用）
//  isWide／isLg 會同步寫回 useGemLayout 的 desktop／lgLayout（GemSection、GemPanel 讀那兩個）。
// ================================================================
import { ref, getCurrentInstance, onUnmounted } from 'vue'
import { desktop, lgLayout } from './useGemLayout.js'

const QUERIES = {
  wide: '(min-width: 1024px), (min-width: 640px) and (orientation: portrait)',
  lg: '(min-width: 1024px)',
  phone: '(max-width: 639px)',
  motion: '(prefers-reduced-motion: reduce)',
  hover: '(any-hover: hover) and (any-pointer: fine)',
}

const isWide = ref(false)
const isLg = ref(false)
const isPhone = ref(false)
const prefersReducedMotion = ref(false)
const canHover = ref(false)

const api = { isWide, isLg, isPhone, prefersReducedMotion, canHover }
let users = 0
let active = null // [{ mql, handler }]

function start() {
  if (typeof window === 'undefined' || !window.matchMedia) return
  const bind = (key, apply) => {
    const mql = window.matchMedia(QUERIES[key])
    const handler = (e) => apply(e.matches)
    apply(mql.matches)
    mql.addEventListener('change', handler)
    return { mql, handler }
  }
  active = [
    bind('wide', (v) => { isWide.value = v; desktop.value = v }),
    bind('lg', (v) => { isLg.value = v; lgLayout.value = v }),
    bind('phone', (v) => { isPhone.value = v }),
    bind('motion', (v) => { prefersReducedMotion.value = v }),
    bind('hover', (v) => { canHover.value = v }),
  ]
}

function stop() {
  for (const { mql, handler } of active ?? []) mql.removeEventListener('change', handler)
  active = null
}

export function useGemViewport() {
  if (users === 0) start()
  users += 1
  if (getCurrentInstance()) {
    onUnmounted(() => {
      users -= 1
      if (users === 0) stop()
    })
  }
  return api
}
