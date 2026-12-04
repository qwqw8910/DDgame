// ================================================================
//  共用音效引擎（Web Audio 即時合成，不需要音檔）
//
//  各遊戲原本各自複製一份：靜音／音量偏好（localStorage）、AudioContext + 壓縮器、
//  envelope / tone / noise / chord / arpeggio、使用者操作後解鎖、震動回饋。
//  這裡收成一份；遊戲只需要定義自己的音色表：
//
//    const engine = createSfxEngine({ prefKey: 'quoridor-sfx', getSounds: () => SOUNDS })
//    const { tone } = engine.synth
//    const SOUNDS = { step(t) { tone(t, { freq: 740, to: 560, dur: 0.08 }) }, ... }
//
//  每次呼叫 createSfxEngine 都是獨立的 AudioContext 與偏好（每款遊戲各自記住音量）。
// ================================================================
import { ref, watch } from 'vue'

const clamp01 = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 0.5)

/**
 * @param {object} spec
 * @param {string} spec.prefKey            localStorage key（{ muted, volume }）
 * @param {() => Record<string, (t: number, opts?: any) => void>} spec.getSounds  音色表（延遲取得，可在之後才定義）
 * @param {number} [spec.defaultVolume=0.5]
 * @param {number} [spec.masterScale=0.55] 音量 1 時 master gain 的實際值
 * @param {Record<string, (e: Event) => void>} [spec.windowListeners]  start/stop 時一併掛上／移除的 window 事件
 * @param {string} [spec.clickSound='click'] 取消靜音時播的提示音
 */
export function createSfxEngine({
  prefKey, getSounds, defaultVolume = 0.5, masterScale = 0.55, windowListeners = {}, clickSound = 'click',
}) {
  function loadPrefs() {
    const base = { muted: false, volume: defaultVolume }
    try { return { ...base, ...JSON.parse(localStorage.getItem(prefKey) ?? '{}') } }
    catch { return base }
  }

  const prefs = loadPrefs()
  const isSfxMuted = ref(!!prefs.muted)
  const sfxVolume = ref(clamp01(prefs.volume))

  let ctx = null
  let master = null
  let noiseBuffer = null

  function applyMasterGain() {
    if (!master || !ctx) return
    const target = isSfxMuted.value ? 0 : sfxVolume.value * masterScale
    master.gain.setTargetAtTime(target, ctx.currentTime, 0.02)
  }

  watch([isSfxMuted, sfxVolume], () => {
    try {
      localStorage.setItem(prefKey, JSON.stringify({ muted: isSfxMuted.value, volume: sfxVolume.value }))
    } catch { /* 略過 */ }
    applyMasterGain()
  })

  function ensureContext() {
    if (ctx || typeof window === 'undefined') return ctx
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return null
    ctx = new AudioCtx()
    // master → 壓縮器 → 輸出：音效密集疊加時不爆音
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

  function getNoise() {
    if (noiseBuffer) return noiseBuffer
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return noiseBuffer
  }

  // ── 基本音色（只在 playSfx 內、context 已建立時被呼叫）────────────
  function envelope(t, gain, attack, dur) {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    g.connect(master)
    return g
  }

  function tone(t, { freq, to, type = 'sine', dur = 0.12, gain = 0.15, attack = 0.004, lp }) {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur)
    const out = envelope(t, gain, attack, dur)
    if (lp) {
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = lp
      osc.connect(f)
      f.connect(out)
    } else {
      osc.connect(out)
    }
    osc.start(t)
    osc.stop(t + dur + 0.03)
  }

  function noise(t, { dur = 0.1, gain = 0.2, type = 'bandpass', freq = 1000, to, q = 1, attack = 0.003 }) {
    const src = ctx.createBufferSource()
    src.buffer = getNoise()
    const f = ctx.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(freq, t)
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur)
    src.connect(f)
    f.connect(envelope(t, gain, attack, dur))
    src.start(t, Math.random() * 0.5)
    src.stop(t + dur + 0.03)
  }

  function chord(t, freqs, opts) {
    freqs.forEach(freq => tone(t, { ...opts, freq }))
  }

  function arpeggio(t, freqs, step, opts) {
    freqs.forEach((freq, i) => tone(t + i * step, { ...opts, freq }))
  }

  // ── 播放 ─────────────────────────────────────────────────────
  function unlockAudio() {
    const c = ensureContext()
    if (c && c.state === 'suspended') c.resume().catch(() => {})
  }

  // delay：秒，同一時間觸發的多個聲音可以錯開
  function playAt(name, delay = 0, opts) {
    if (isSfxMuted.value) return
    const c = ensureContext()
    if (!c || c.state !== 'running') return
    getSounds()[name]?.(c.currentTime + 0.005 + delay, opts)
  }

  const playSfx = (name, opts) => playAt(name, 0, opts)

  // 手機震動回饋（跟著靜音開關）
  function haptic(pattern) {
    if (isSfxMuted.value) return
    try { navigator.vibrate?.(pattern) } catch { /* 略過 */ }
  }

  // 瀏覽器要求先有使用者操作才能出聲：第一次點擊／按鍵時解鎖。多個元件共用時以計數管理
  let listeners = 0
  function startSfx() {
    if (typeof window === 'undefined') return
    if (listeners++ > 0) return
    for (const [ev, fn] of Object.entries(windowListeners)) window.addEventListener(ev, fn)
    window.addEventListener('pointerdown', unlockAudio, { passive: true })
    window.addEventListener('keydown', unlockAudio)
  }

  function stopSfx() {
    if (typeof window === 'undefined' || listeners === 0) return
    if (--listeners > 0) return
    for (const [ev, fn] of Object.entries(windowListeners)) window.removeEventListener(ev, fn)
    window.removeEventListener('pointerdown', unlockAudio)
    window.removeEventListener('keydown', unlockAudio)
  }

  function toggleSfxMute() {
    isSfxMuted.value = !isSfxMuted.value
    if (!isSfxMuted.value) {
      unlockAudio()
      setTimeout(() => playSfx(clickSound), 30)
    }
    return isSfxMuted.value
  }

  return {
    isSfxMuted, sfxVolume,
    synth: { tone, noise, chord, arpeggio, envelope },
    unlockAudio, playSfx, playAt, haptic, startSfx, stopSfx, toggleSfxMute,
  }
}
