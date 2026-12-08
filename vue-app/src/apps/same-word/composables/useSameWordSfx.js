// ================================================================
//  同詞相遇 — 音效與震動（偏好、解鎖、震動在共用引擎，本檔只定義音色）
//  playSfx('submit' | 'tick' | 'flip' | 'group' | 'cheer' | 'miss' | 'turn' | 'click')
//  group 需帶 { size }：同詞組越大音越高
// ================================================================
import { createSfxEngine } from '@/shared/composables/createSfxEngine.js'

const engine = createSfxEngine({ prefKey: 'same-word-sfx', getSounds: () => SOUNDS })
const { tone, noise, arpeggio } = engine.synth

const SOUNDS = {
  // 送出成功：短促確認音
  submit(t) {
    arpeggio(t, [784, 1175], 0.06, { dur: 0.1, gain: 0.12, type: 'triangle' })
  },
  // 最後 3 秒
  tick(t) {
    tone(t, { freq: 1200, to: 900, dur: 0.05, gain: 0.1, type: 'square', lp: 2400 })
  },
  // 翻牌
  flip(t) {
    noise(t, { dur: 0.07, gain: 0.09, freq: 2600, to: 900, q: 0.8 })
  },
  // 同詞組成立：上升和弦，每多一人升一個全音
  group(t, { size = 2 } = {}) {
    const base = 440 * 2 ** ((Math.min(size, 12) - 2) / 6)
    arpeggio(t, [base, base * 1.26, base * 1.5], 0.06, { dur: 0.22, gain: 0.1, type: 'triangle' })
  },
  // 全員同詞／終局成功：歡呼琶音
  cheer(t) {
    arpeggio(t, [523, 659, 784, 1047, 1319, 1568], 0.08, { dur: 0.35, gain: 0.12, type: 'triangle' })
  },
  // 沒人同詞：低沉一聲
  miss(t) {
    tone(t, { freq: 180, to: 90, dur: 0.4, gain: 0.2 })
  },
  // 接句輪到自己
  turn(t) {
    arpeggio(t, [660, 880], 0.1, { dur: 0.18, gain: 0.12 })
  },
  click(t) {
    tone(t, { freq: 900, to: 600, dur: 0.05, gain: 0.1 })
  },
}

const { playSfx, playAt, haptic, isSfxMuted, startSfx, stopSfx, toggleSfxMute } = engine

export function useSameWordSfx() {
  return { isSfxMuted, startSfx, stopSfx, toggleSfxMute, playSfx, playAt, haptic }
}
