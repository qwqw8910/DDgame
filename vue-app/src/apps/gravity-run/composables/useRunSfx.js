// ================================================================
//  重力跑者 — 音效（Web Audio 即時合成，不需要音檔）
//  模組層級單例：單人與同機共用同一個 AudioContext 與靜音偏好
//  playSfx('flip' | 'land' | 'die' | 'tick' | 'go' | 'record' | 'round' | 'win' | 'lose' | 'click', opts)
// ================================================================
import { createSfxEngine } from '@/shared/composables/createSfxEngine.js'
import { GR } from '../data/constants.js'

const engine = createSfxEngine({ prefKey: GR.storage.sfx, getSounds: () => SOUNDS })
const { tone, noise } = engine.synth

// 同機最多 4 人：每人一個音高，聽得出是誰翻的
const PLAYER_PITCH = [1, 1.26, 0.84, 1.5]

const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]

const SOUNDS = {
  // 翻轉：往上翻＝上滑音、往下翻＝下滑音
  flip(t, { up = true, player = 0 } = {}) {
    const k = PLAYER_PITCH[player] ?? 1
    tone(t, { freq: (up ? 420 : 640) * k, to: (up ? 680 : 380) * k, dur: 0.07, gain: 0.09, type: 'triangle' })
  },
  land(t, { player = 0 } = {}) {
    tone(t, { freq: 150 * (PLAYER_PITCH[player] ?? 1), to: 90, dur: 0.05, gain: 0.07, type: 'sine' })
  },
  die(t) {
    noise(t, { dur: 0.35, gain: 0.28, type: 'lowpass', freq: 1800, to: 160 })
    tone(t, { freq: 220, to: 55, dur: 0.4, gain: 0.16, type: 'sawtooth', lp: 900 })
  },
  // 倒數
  tick(t) {
    tone(t, { freq: 660, dur: 0.09, gain: 0.12, type: 'square', lp: 2400 })
  },
  go(t) {
    tone(t, { freq: 990, dur: 0.22, gain: 0.14, type: 'square', lp: 3200 })
  },
  record(t) {
    ;[0, 2, 4, 5].forEach((s, k) => tone(t + k * 0.08, { freq: SCALE[s], dur: 0.22, gain: 0.12, type: 'triangle' }))
  },
  round(t) {
    tone(t, { freq: SCALE[2], dur: 0.12, gain: 0.12, type: 'triangle' })
    tone(t + 0.1, { freq: SCALE[4], dur: 0.2, gain: 0.12, type: 'triangle' })
  },
  win(t) {
    ;[0, 2, 4, 5, 4, 5].forEach((s, k) => tone(t + k * 0.1, { freq: SCALE[s], dur: 0.3, gain: 0.13, type: 'triangle' }))
  },
  lose(t) {
    ;[3, 2, 1, 0].forEach((s, k) => tone(t + k * 0.12, { freq: SCALE[s] / 2, dur: 0.28, gain: 0.12 }))
  },
  click(t) {
    tone(t, { freq: 900, to: 600, dur: 0.05, gain: 0.1 })
  },
}

const { playSfx, haptic, isSfxMuted, sfxVolume, startSfx, stopSfx, toggleSfxMute, unlockAudio } = engine

export function useRunSfx() {
  return { isSfxMuted, sfxVolume, startSfx, stopSfx, toggleSfxMute, playSfx, haptic, unlockAudio }
}
