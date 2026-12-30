// ================================================================
//  九宮格失控修復 — 音效（偏好、解鎖在共用引擎，本檔只定義音色）
//  playSfx('turn' | 'submit' | 'tick' | 'lock' | 'flip' | 'vote' | 'award' | 'click')
// ================================================================
import { createSfxEngine } from '@/shared/composables/createSfxEngine.js'

const engine = createSfxEngine({ prefKey: 'nine-grid-sfx', getSounds: () => SOUNDS })
const { tone, noise, arpeggio } = engine.synth

const SOUNDS = {
  // 新的一格開始
  turn(t) { arpeggio(t, [523, 784], 0.09, { dur: 0.16, gain: 0.12, type: 'triangle' }) },
  // 送出：按下印章
  submit(t) {
    noise(t, { dur: 0.06, gain: 0.16, freq: 900, to: 300, q: 0.8 })
    tone(t + 0.02, { freq: 330, to: 220, dur: 0.12, gain: 0.16, type: 'triangle' })
  },
  // 最後 5 秒
  tick(t) { tone(t, { freq: 1200, to: 900, dur: 0.05, gain: 0.1, type: 'square', lp: 2400 }) },
  // 揭曉：一格一格鎖上去，越後面音越高
  lock(t, { step = 0 } = {}) {
    noise(t, { dur: 0.05, gain: 0.12, freq: 2200, to: 1200, q: 1.2 })
    tone(t, { freq: 300 * 2 ** (step / 12), dur: 0.12, gain: 0.12, type: 'triangle' })
  },
  // 揭曉：中間從原圖翻成補畫的
  flip(t) {
    noise(t, { dur: 0.35, gain: 0.14, freq: 500, to: 2600, q: 0.9 })
    tone(t + 0.35, { freq: 520, to: 180, dur: 0.32, gain: 0.16, type: 'triangle' })
  },
  vote(t) { tone(t, { freq: 660, to: 880, dur: 0.09, gain: 0.12, type: 'triangle' }) },
  award(t) { arpeggio(t, [523, 659, 784, 1047], 0.08, { dur: 0.3, gain: 0.12, type: 'triangle' }) },
  click(t) { tone(t, { freq: 900, to: 600, dur: 0.05, gain: 0.1 }) },
}

const { playSfx, isSfxMuted, startSfx, stopSfx, toggleSfxMute } = engine

export function useNineGridSfx() {
  return { playSfx, isSfxMuted, startSfx, stopSfx, toggleSfxMute }
}
