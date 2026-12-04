// ================================================================
//  默契字囊團 — 音效引擎（Web Audio 即時合成，不需要任何音檔）
//  模組層級單例：大廳 / 房間共用同一個 AudioContext 與靜音偏好
//  用法：playSfx('submit')；階段切換仍可透過 'character-storm:phase-cue' 事件觸發
// ================================================================
import { createSfxEngine } from '@/shared/composables/createSfxEngine.js'

// 偏好、AudioContext、解鎖、震動都在共用引擎；本檔只定義音色
// v2：預設音量改 50%，不沿用舊的 70% 偏好
const engine = createSfxEngine({
  prefKey: 'cs-sfx-v2',
  getSounds: () => SOUNDS,
  // 頁面用 window 事件通知階段切換（舊的 phase-cue），跟著 start/stop 掛上／移除
  windowListeners: { 'character-storm:phase-cue': e => handlePhaseCue(e) },
})
const { tone, noise, chord, arpeggio } = engine.synth

// ── 音效表 ──────────────────────────────────────────────────────
const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, E6 = 1318.5, G6 = 1568

const SOUNDS = {
  // 字牌落桌：木頭碰撞
  tile(t) {
    noise(t, { dur: 0.05, gain: 0.32, freq: 2400, q: 1.4 })
    tone(t, { freq: 240, to: 110, dur: 0.08, gain: 0.22 })
  },
  // 打字：極短的輕敲
  type(t) {
    noise(t, { dur: 0.025, gain: 0.1, type: 'highpass', freq: 3500 })
  },
  // 自己送出提示 / 答案
  submit(t) {
    SOUNDS.tile(t)
    tone(t + 0.05, { freq: E6, dur: 0.12, gain: 0.08, type: 'triangle' })
    tone(t + 0.12, { freq: G6, dur: 0.2, gain: 0.08, type: 'triangle' })
  },
  // 其他人送出
  pop(t) {
    tone(t, { freq: 480, to: 920, dur: 0.09, gain: 0.14 })
  },
  // 玩家加入
  join(t) {
    tone(t, { freq: 660, dur: 0.08, gain: 0.12 })
    tone(t + 0.08, { freq: 990, dur: 0.14, gain: 0.12 })
  },
  // 一般按鈕
  click(t) {
    tone(t, { freq: 900, to: 700, dur: 0.05, gain: 0.08, type: 'triangle' })
  },
  // 倒數滴答（最後 10 秒）
  tick(t) {
    tone(t, { freq: 1250, dur: 0.04, gain: 0.1, type: 'triangle' })
  },
  // 倒數最後 3 秒：加上低音心跳
  tickUrgent(t) {
    tone(t, { freq: 1700, dur: 0.05, gain: 0.13, type: 'triangle' })
    tone(t, { freq: 90, to: 55, dur: 0.14, gain: 0.3 })
  },
  // 回合開始：風聲掃過 + 和弦
  roundStart(t) {
    noise(t, { dur: 0.45, gain: 0.26, freq: 280, to: 3800, q: 0.8, attack: 0.12 })
    chord(t + 0.3, [C5, E5, G5], { dur: 0.45, gain: 0.06, type: 'triangle' })
    tone(t + 0.3, { freq: 130.8, to: 98, dur: 0.3, gain: 0.25 })
  },
  // 輪到猜題者作答
  turn(t) {
    tone(t, { freq: 740, dur: 0.08, gain: 0.1, type: 'triangle' })
    tone(t + 0.09, { freq: 988, dur: 0.16, gain: 0.1, type: 'triangle' })
  },
  // 揭曉倒數鼓聲
  drum(t) {
    tone(t, { freq: 190, to: 70, dur: 0.22, gain: 0.42 })
    noise(t, { dur: 0.07, gain: 0.16, type: 'lowpass', freq: 1400 })
  },
  // 答對：上行琶音 + 閃光
  correct(t) {
    arpeggio(t, [C5, E5, G5, C6], 0.075, { dur: 0.3, gain: 0.11, type: 'triangle' })
    chord(t + 0.32, [C6, E6, G6], { dur: 0.6, gain: 0.05, type: 'sine' })
    arpeggio(t + 0.36, [2093, 2637, 3136, 4186], 0.05, { dur: 0.12, gain: 0.035 })
    noise(t + 0.3, { dur: 0.5, gain: 0.08, type: 'highpass', freq: 6000, attack: 0.01 })
  },
  // 答錯：下滑的「哇哇」
  wrong(t) {
    tone(t, { freq: 311, to: 293, dur: 0.26, gain: 0.13, type: 'sawtooth', lp: 1100 })
    tone(t + 0.28, { freq: 277, to: 196, dur: 0.6, gain: 0.13, type: 'sawtooth', lp: 900 })
  },
  // 答案揭曉：閃爍上行
  reveal(t) {
    arpeggio(t, [G5, C6, E6, G6], 0.06, { dur: 0.22, gain: 0.06 })
  },
  // 一局結束：小號角
  finished(t) {
    tone(t, { freq: G5 / 2, dur: 0.14, gain: 0.1, type: 'square', lp: 2200 })
    tone(t + 0.15, { freq: G5 / 2, dur: 0.1, gain: 0.1, type: 'square', lp: 2200 })
    tone(t + 0.26, { freq: C5, dur: 0.18, gain: 0.1, type: 'square', lp: 2200 })
    chord(t + 0.46, [C5, E5, G5, C6], { dur: 0.9, gain: 0.06, type: 'triangle' })
    noise(t + 0.46, { dur: 0.8, gain: 0.07, type: 'highpass', freq: 5000, attack: 0.01 })
  },
  // 丟火：呼～
  fire(t) {
    noise(t, { dur: 0.4, gain: 0.24, freq: 450, to: 2600, q: 1.2, attack: 0.05 })
  },
  // 丟蛋：飛出去 → 啪
  egg(t) {
    tone(t, { freq: 520, to: 260, dur: 0.3, gain: 0.08 })
    noise(t + 0.62, { dur: 0.14, gain: 0.34, type: 'lowpass', freq: 900 })
    tone(t + 0.62, { freq: 150, to: 60, dur: 0.14, gain: 0.26 })
  },
  // 100 分：叮叮叮↑
  score(t) {
    arpeggio(t, [G5, C6, E6], 0.07, { dur: 0.2, gain: 0.07, type: 'triangle' })
  },
  // 輸入錯誤
  error(t) {
    tone(t, { freq: 155, dur: 0.08, gain: 0.14, type: 'square', lp: 700 })
    tone(t + 0.11, { freq: 155, dur: 0.1, gain: 0.14, type: 'square', lp: 700 })
  },
}

// 舊的 phase-cue 事件名稱 → 新音效
const CUE_TO_SOUND = {
  'phase-round1-start': 'roundStart',
  'phase-round2-start': 'roundStart',
  'phase-round1-answer': 'turn',
  'phase-round2-answer': 'turn',
  'phase-reveal': 'reveal',
  'phase-finished': 'finished',
}

const { isSfxMuted, sfxVolume, unlockAudio, playSfx, haptic, startSfx, stopSfx, toggleSfxMute } = engine

function handlePhaseCue(event) {
  const sound = CUE_TO_SOUND[event?.detail?.cue]
  if (sound) playSfx(sound)
}

export function useCharacterStormSfx() {
  return {
    isSfxMuted,
    sfxVolume,
    unlockSfx: unlockAudio,
    startSfx,
    stopSfx,
    toggleSfxMute,
    playSfx,
    haptic,
  }
}
