// ================================================================
//  步步為營 — 音效引擎（Web Audio 即時合成，不需要任何音檔）
//  模組層級單例：共用同一個 AudioContext 與靜音偏好（做法同 useDotsBoxesSfx）
//  用法：const { playSfx, haptic, isSfxMuted, toggleSfxMute, startSfx, stopSfx } = useQuoridorSfx()
//  playSfx('step' | 'jump' | 'wall' | 'deny' | 'turn' | 'win' | 'lose' | 'join' | 'click')
// ================================================================
import { ref, watch } from 'vue'

const PREF_KEY = 'quoridor-sfx'
const clamp01 = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 0.5)

function loadPrefs() {
  const base = { muted: false, volume: 0.5 }
  try { return { ...base, ...JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') } }
  catch { return base }
}

const prefs = loadPrefs()
const isSfxMuted = ref(!!prefs.muted)
const sfxVolume = ref(clamp01(prefs.volume))

let ctx = null
let master = null

watch([isSfxMuted, sfxVolume], () => {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ muted: isSfxMuted.value, volume: sfxVolume.value }))
  } catch { /* 略過 */ }
  applyMasterGain()
})

function applyMasterGain() {
  if (!master || !ctx) return
  const target = isSfxMuted.value ? 0 : sfxVolume.value * 0.55
  master.gain.setTargetAtTime(target, ctx.currentTime, 0.02)
}

function ensureContext() {
  if (ctx || typeof window === 'undefined') return ctx
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return null
  ctx = new AudioCtx()
  // master → 壓縮器 → 輸出：音效疊加不爆音
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -14
  comp.knee.value = 12
  comp.ratio.value = 4
  master = ctx.createGain()
  master.connect(comp)
  comp.connect(ctx.destination)
  applyMasterGain()
  return ctx
}

function envelope(t, gain, attack, dur) {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  g.connect(master)
  return g
}

function tone(t, { freq, to, type = 'sine', dur = 0.12, gain = 0.15, attack = 0.004 }) {
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  osc.connect(envelope(t, gain, attack, dur))
  osc.start(t)
  osc.stop(t + dur + 0.03)
}

// 音階：C 大調五聲
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5]

const SOUNDS = {
  // 棋子移動：輕巧單音
  step(t) {
    tone(t, { freq: 740, to: 560, dur: 0.08, gain: 0.14, type: 'triangle' })
  },
  // 跳過對手：兩音上跳
  jump(t) {
    tone(t, { freq: SCALE[1], dur: 0.09, gain: 0.14, type: 'triangle' })
    tone(t + 0.07, { freq: SCALE[4], dur: 0.16, gain: 0.14, type: 'triangle' })
  },
  // 放擋板：沉實的木塊聲
  wall(t) {
    tone(t, { freq: 190, to: 90, dur: 0.12, gain: 0.26, type: 'triangle' })
    tone(t, { freq: 620, to: 300, dur: 0.04, gain: 0.07 })
  },
  // 非法操作被拒：短促低音
  deny(t) {
    tone(t, { freq: 160, to: 120, dur: 0.13, gain: 0.16, type: 'square' })
  },
  // 輪到你：輕柔兩音
  turn(t) {
    tone(t, { freq: 660, dur: 0.1, gain: 0.08 })
    tone(t + 0.09, { freq: 880, dur: 0.16, gain: 0.08 })
  },
  win(t) {
    ;[0, 2, 4, 5, 7].forEach((s, k) => tone(t + k * 0.09, { freq: SCALE[s], dur: 0.28, gain: 0.13, type: 'triangle' }))
  },
  lose(t) {
    ;[4, 3, 2, 0].forEach((s, k) => tone(t + k * 0.13, { freq: SCALE[s] / 2, dur: 0.3, gain: 0.12, type: 'sine' }))
  },
  join(t) {
    tone(t, { freq: 660, dur: 0.08, gain: 0.12 })
    tone(t + 0.08, { freq: 990, dur: 0.12, gain: 0.1 })
  },
  click(t) {
    tone(t, { freq: 900, to: 600, dur: 0.05, gain: 0.1 })
  },
}

function unlockAudio() {
  const c = ensureContext()
  if (c && c.state === 'suspended') c.resume().catch(() => {})
}

function playSfx(name, opts) {
  if (isSfxMuted.value) return
  const c = ensureContext()
  if (!c || c.state !== 'running') return
  SOUNDS[name]?.(c.currentTime + 0.005, opts)
}

// 手機震動回饋（跟著靜音開關）
function haptic(pattern) {
  if (isSfxMuted.value) return
  try { navigator.vibrate?.(pattern) } catch { /* 略過 */ }
}

let listeners = 0

export function useQuoridorSfx() {
  // 瀏覽器要求先有使用者操作才能出聲：第一次點擊／按鍵時解鎖
  function startSfx() {
    if (typeof window === 'undefined') return
    if (listeners++ > 0) return
    window.addEventListener('pointerdown', unlockAudio, { passive: true })
    window.addEventListener('keydown', unlockAudio)
  }

  function stopSfx() {
    if (typeof window === 'undefined' || listeners === 0) return
    if (--listeners > 0) return
    window.removeEventListener('pointerdown', unlockAudio)
    window.removeEventListener('keydown', unlockAudio)
  }

  function toggleSfxMute() {
    isSfxMuted.value = !isSfxMuted.value
    if (!isSfxMuted.value) {
      unlockAudio()
      setTimeout(() => playSfx('click'), 30)
    }
    return isSfxMuted.value
  }

  return { isSfxMuted, sfxVolume, startSfx, stopSfx, toggleSfxMute, playSfx, haptic }
}
