// ================================================================
//  步步為營 — 音效引擎（Web Audio 即時合成，不需要任何音檔）
//  模組層級單例：共用同一個 AudioContext 與靜音偏好（做法同 useDotsBoxesSfx）
//  用法：const { playSfx, haptic, isSfxMuted, toggleSfxMute, startSfx, stopSfx } = useQuoridorSfx()
//  playSfx('step' | 'jump' | 'wall' | 'deny' | 'turn' | 'win' | 'lose' | 'join' | 'click')
// ================================================================
import { createSfxEngine } from '@/shared/composables/createSfxEngine.js'

// 偏好、AudioContext、解鎖、震動都在共用引擎；本檔只定義音色
const engine = createSfxEngine({ prefKey: 'quoridor-sfx', getSounds: () => SOUNDS })
const { tone } = engine.synth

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

const { playSfx, haptic, isSfxMuted, sfxVolume, startSfx, stopSfx, toggleSfxMute } = engine

export function useQuoridorSfx() {
  return { isSfxMuted, sfxVolume, startSfx, stopSfx, toggleSfxMute, playSfx, haptic }
}
