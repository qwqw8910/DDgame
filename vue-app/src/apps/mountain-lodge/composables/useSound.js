// 山中別館 — 音效 / 環境音（素材放在 public/mountain-lodge/audio/）
// 音效預設開啟、音量 50%（0~1），偏好存在 localStorage。
import { ref, watch } from 'vue'
import { createSfxEngine } from '@/shared/composables/createSfxEngine.js'

const BASE = `${import.meta.env.BASE_URL}mountain-lodge/audio/`

const SOUNDS = {
    flip: { src: 'sfx/card-flip.mp3', volume: 0.7, group: 'sfx' },
    pass: { src: 'sfx/card-pass.mp3', volume: 0.7, group: 'sfx' },
    tick: { src: 'sfx/tick.mp3', volume: 0.5, group: 'sfx', loop: true },
}

const KEY = 'lodge-sound'
function loadPrefs() {
    const base = { sfx: true, sfxVol: 0.5 }
    try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } }
    catch { return base }
}

// 模組層級單例：多個元件共用同一份開關與 Audio 物件
const prefs = loadPrefs()
const sfxOn = ref(!!prefs.sfx)
const clamp01 = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 1)
const sfxVol = ref(clamp01(prefs.sfxVol))
const audios = {}
const wantedLoops = new Set()
let retryBound = false

watch([sfxOn, sfxVol], () => {
    try {
        localStorage.setItem(KEY, JSON.stringify({ sfx: sfxOn.value, sfxVol: sfxVol.value }))
    } catch { /* 略過 */ }
    applyVolumes()
    syncLoops()
})

function volumeOf(name) {
    const def = SOUNDS[name]
    return def.volume * sfxVol.value
}

// 調整音量時，已建立的 Audio 立即生效（倒數 tick 正在播放中）
function applyVolumes() {
    for (const name of Object.keys(audios)) audios[name].volume = volumeOf(name)
}

function enabled() {
    return sfxOn.value
}

function get(name) {
    if (!audios[name]) {
        const def = SOUNDS[name]
        const a = new Audio(BASE + def.src)
        a.volume = volumeOf(name)
        a.loop = !!def.loop
        a.preload = 'auto'
        audios[name] = a
    }
    return audios[name]
}

// 瀏覽器在使用者互動前會擋自動播放：失敗時等下一次點擊再重試
function safePlay(a) {
    a.play()?.catch(() => {
        if (retryBound) return
        retryBound = true
        window.addEventListener('pointerdown', () => { retryBound = false; syncLoops() }, { once: true })
    })
}

function syncLoops() {
    for (const name of Object.keys(SOUNDS)) {
        if (!SOUNDS[name].loop) continue
        const a = get(name)
        if (wantedLoops.has(name) && enabled(name)) { if (a.paused) safePlay(a) }
        else if (!a.paused) { a.pause(); if (name === 'tick') a.currentTime = 0 }
    }
}

// ── 即時合成音效（Web Audio，不需音檔）：跟著「音效」開關與音量 ──────────
const synthEngine = createSfxEngine({ prefKey: 'lodge-synth', getSounds: () => SYNTH, masterScale: 0.6 })
const { tone, noise, chord, arpeggio } = synthEngine.synth
watch([sfxOn, sfxVol], () => {
    synthEngine.isSfxMuted.value = !sfxOn.value
    synthEngine.sfxVolume.value = sfxVol.value
}, { immediate: true })
synthEngine.startSfx()

const SYNTH = {
    // 點選地點 / 牌
    select(t) { tone(t, { freq: 520, to: 680, dur: 0.06, gain: 0.08, type: 'triangle' }) },
    // 階段切換：低沉老鐘
    bell(t) {
        chord(t, [196, 293.7, 392], { dur: 1.6, gain: 0.07, type: 'sine', attack: 0.01 })
        tone(t, { freq: 784, dur: 0.9, gain: 0.025, type: 'sine' })
    },
    // 輪到你：上行雙音
    myTurn(t) { arpeggio(t, [659.3, 987.8], 0.12, { dur: 0.35, gain: 0.1, type: 'triangle' }) },
    // 投出一票：沉悶落下
    vote(t) {
        tone(t, { freq: 180, to: 90, dur: 0.18, gain: 0.18, type: 'sine' })
        noise(t, { dur: 0.08, gain: 0.08, freq: 600, type: 'lowpass' })
    },
    // 公開身份：不協和的緊張重音
    sting(t) {
        noise(t, { dur: 0.5, gain: 0.12, freq: 300, to: 2400, type: 'bandpass', q: 2 })
        chord(t + 0.05, [138.6, 146.8, 207.7], { dur: 1.1, gain: 0.06, type: 'sawtooth', lp: 900 })
    },
    // 結算翻牌（逐張錯開）
    reveal(t) { noise(t, { dur: 0.09, gain: 0.12, freq: 2600, to: 900, type: 'bandpass', q: 1.5 }) },
    // 閱牌倒數最後幾秒
    beep(t) { tone(t, { freq: 880, dur: 0.07, gain: 0.07, type: 'square', lp: 2000 }) },
    win(t) { arpeggio(t, [523.3, 659.3, 784, 1046.5], 0.11, { dur: 0.5, gain: 0.1, type: 'triangle' }) },
    lose(t) { arpeggio(t, [392, 349.2, 311.1, 233.1], 0.16, { dur: 0.6, gain: 0.09, type: 'sine' }) },
    click(t) { SYNTH.select(t) },
}

function play(name, delay = 0) {
    if (!SOUNDS[name]) { synthEngine.playAt(name, delay); return }
    if (!enabled(name)) return
    const a = get(name)
    a.currentTime = 0
    safePlay(a)
}

function setLoop(name, wanted) {
    if (wanted) wantedLoops.add(name)
    else wantedLoops.delete(name)
    syncLoops()
}

function stopAll() {
    wantedLoops.clear()
    syncLoops()
}

export function useSound() {
    return {
        sfxOn, sfxVol, play, setLoop, stopAll, haptic: synthEngine.haptic,
        toggleSfx: () => { sfxOn.value = !sfxOn.value },
    }
}
