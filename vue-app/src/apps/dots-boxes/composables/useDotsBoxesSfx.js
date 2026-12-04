// ================================================================
//  點格棋 — 音效引擎（Web Audio 即時合成，不需要任何音檔）
//  模組層級單例：共用同一個 AudioContext 與靜音偏好（做法同 useGemTdSfx / useCharacterStormSfx）
//  用法：const { playSfx, haptic, isSfxMuted, toggleSfxMute, startSfx, stopSfx } = useDotsBoxesSfx()
//  playSfx('line' | 'claim' | 'turn' | 'win' | 'lose' | 'draw' | 'join' | 'click', { level })
//  level（claim 專用）：1–5，分值越高音越高
// ================================================================
import { createSfxEngine } from '@/shared/composables/createSfxEngine.js'

// 偏好、AudioContext、解鎖、震動都在共用引擎；本檔只定義音色
const engine = createSfxEngine({ prefKey: 'dots-boxes-sfx', getSounds: () => SOUNDS })
const { tone } = engine.synth

// 音階：C 大調五聲，分值 1–5 對應往上一階
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5]

const SOUNDS = {
  // 畫線：短促的木頭輕敲
  line(t) {
    tone(t, { freq: 330, to: 150, dur: 0.07, gain: 0.2, type: 'triangle' })
    tone(t, { freq: 1800, to: 900, dur: 0.03, gain: 0.05 })
  },
  // 拿下格子：兩音上行，分值越高音越高
  claim(t, { level = 1 } = {}) {
    const i = Math.min(SCALE.length - 3, Math.max(0, level - 1))
    tone(t, { freq: SCALE[i], dur: 0.14, gain: 0.16, type: 'triangle' })
    tone(t + 0.07, { freq: SCALE[i + 2], dur: 0.22, gain: 0.14, type: 'triangle' })
  },
  // 輪到你：輕柔的提示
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
  draw(t) {
    tone(t, { freq: SCALE[2], dur: 0.2, gain: 0.12, type: 'triangle' })
    tone(t + 0.15, { freq: SCALE[2], dur: 0.3, gain: 0.12, type: 'triangle' })
  },
  join(t) {
    tone(t, { freq: 660, dur: 0.08, gain: 0.12 })
    tone(t + 0.08, { freq: 990, dur: 0.12, gain: 0.1 })
  },
  click(t) {
    tone(t, { freq: 900, to: 600, dur: 0.05, gain: 0.1 })
  },
}

const { playSfx, haptic, isSfxMuted, sfxVolume, startSfx, stopSfx, toggleSfxMute } = engine

export function useDotsBoxesSfx() {
  return { isSfxMuted, sfxVolume, startSfx, stopSfx, toggleSfxMute, playSfx, haptic }
}
