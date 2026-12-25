// ================================================================
//  擺盤模式 — 音效（Web Audio 即時合成）。偏好、解鎖、震動都在共用引擎，這裡只有音色
//  連擊越高，擊殺音越高：用五聲音階，怎麼疊都好聽
// ================================================================
import { onMounted, onUnmounted } from 'vue'
import { createSfxEngine } from '@/shared/composables/createSfxEngine.js'

const engine = createSfxEngine({ prefKey: 'gem-td-plates-sfx', getSounds: () => SOUNDS, clickSound: 'coin' })
const SCALE = [0, 2, 4, 7, 9]
const note = n => 392 * 2 ** ((Math.floor(n / 5) * 12 + SCALE[n % 5]) / 12)
const tone = (t, freq, dur, { at = 0, ...opts } = {}) => engine.synth.tone(t + at, { freq, dur, attack: 0.008, ...opts })
const run = (t, notes, gap, dur, opts) => notes.forEach((n, i) => tone(t, note(n), dur, { ...opts, at: i * gap }))

const SOUNDS = {
  shot(t) { tone(t, 900 + Math.random() * 200, 0.03, { type: 'triangle', gain: 0.05 }) },
  kill(t, { combo = 0 } = {}) {
    const f = note(Math.min(combo, 24))
    tone(t, f, 0.14, { type: 'triangle', gain: 0.32 })
    tone(t, f * 2, 0.07, { gain: 0.12 })
  },
  place(t) { tone(t, 190, 0.12, { type: 'triangle', gain: 0.7, to: 85 }); tone(t, 520, 0.06, { gain: 0.18, at: 0.03 }) },
  turn(t) { tone(t, 620, 0.05, { type: 'triangle', gain: 0.2, to: 760 }) },
  merge(t) { run(t, [3, 5, 7, 9], 0.055, 0.18, { type: 'triangle', gain: 0.35 }) },
  evolve(t) { run(t, [3, 5, 7, 8, 10, 12], 0.07, 0.5, { type: 'triangle', gain: 0.32 }); tone(t, 98, 0.8, { gain: 0.8, to: 49 }) },
  bite(t) { tone(t, 160, 0.32, { type: 'sawtooth', gain: 0.4, to: 55 }); tone(t, 90, 0.4, { gain: 0.7, to: 40 }) },
  boss(t) { tone(t, 110, 0.5, { type: 'sawtooth', gain: 0.3, to: 82 }); tone(t, 82, 0.7, { type: 'sawtooth', gain: 0.3, at: 0.3, to: 62 }) },
  freeze(t) { run(t, [17, 15, 13, 12, 10], 0.04, 0.35, { gain: 0.25 }) },
  offer(t) { run(t, [4, 6, 9], 0.08, 0.35, { type: 'triangle', gain: 0.3 }) },
  no(t) { tone(t, 170, 0.12, { type: 'square', gain: 0.12, to: 130 }) },
  coin(t) { tone(t, 1180, 0.06, { gain: 0.2 }); tone(t, 1570, 0.12, { gain: 0.2, at: 0.05 }) },
  win(t) { run(t, [2, 4, 6, 7, 9, 11, 12], 0.1, 0.45, { type: 'triangle', gain: 0.35 }) },
  lose(t) { run(t, [7, 5, 4, 2, 0], 0.15, 0.4, { type: 'triangle', gain: 0.3 }) },
}

const GAPS = { shot: 60, kill: 35 } // 毫秒；太密的聲音會糊在一起
const last = {}
function play(name, opts) {
  const now = performance.now()
  if (now - (last[name] ?? 0) < (GAPS[name] ?? 20)) return
  last[name] = now
  engine.playSfx(name, opts)
}

export function usePlatesSfx() {
  onMounted(engine.startSfx)
  onUnmounted(engine.stopSfx)
  return { play, haptic: engine.haptic, muted: engine.isSfxMuted, toggleMute: engine.toggleSfxMute }
}
