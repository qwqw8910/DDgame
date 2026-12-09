// 月夜村莊 — 音效 / 環境音（Web Audio 即時合成，不需要任何音檔）
// 音效（sfx）與環境音（夜：風 + 蟲鳴；晝：微風 + 鳥鳴）各自有開關與 0~1 音量，偏好存在 localStorage。
// 注意：音效只能依「公開的階段／回合開始」觸發，絕不能依角色的行動（做了什麼、有沒有做）而不同，
// 否則會洩漏誰有能力。夜晚各回合的開場音（step_*）在回合開始時全員同步播放，與行動無關。
import { ref, watch } from 'vue'

const KEY = 'ww-sound'
function loadPrefs() {
    const base = { sfx: true, ambient: true, sfxVol: 0.6, ambientVol: 0.5 }
    try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } }
    catch { return base }
}

const clamp01 = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 1)
const prefs = loadPrefs()
const sfxOn = ref(!!prefs.sfx)
const ambientOn = ref(!!prefs.ambient)
const sfxVol = ref(clamp01(prefs.sfxVol))
const ambientVol = ref(clamp01(prefs.ambientVol))

let ctx = null
let sfxBus = null
let ambBus = null
let ambient = null       // { kind, stop() }
let wantedAmbient = null // 'night' | 'day' | null
let unlockBound = false

watch([sfxOn, ambientOn, sfxVol, ambientVol], () => {
    try {
        localStorage.setItem(KEY, JSON.stringify({
            sfx: sfxOn.value, ambient: ambientOn.value, sfxVol: sfxVol.value, ambientVol: ambientVol.value,
        }))
    } catch { /* 略過 */ }
    applyVolumes()
    syncAmbient()
})

function applyVolumes() {
    if (sfxBus) sfxBus.gain.value = sfxOn.value ? sfxVol.value : 0
    if (ambBus) ambBus.gain.value = ambientOn.value ? ambientVol.value : 0
}

function ensureCtx() {
    if (ctx) return ctx
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!AC) return null
    ctx = new AC()
    sfxBus = ctx.createGain()
    ambBus = ctx.createGain()
    // 分頁在背景時暫停音訊（省電、不吵），回來再繼續
    document.addEventListener('visibilitychange', () => {
        if (!ctx) return
        if (document.hidden) ctx.suspend().catch(() => {})
        else ctx.resume().catch(() => {})
    })
    sfxBus.connect(ctx.destination)
    ambBus.connect(ctx.destination)
    applyVolumes()
    return ctx
}

// 瀏覽器在使用者互動前不讓 AudioContext 出聲：等第一次點擊再解鎖並補播環境音
function unlockOnGesture() {
    if (unlockBound || typeof window === 'undefined') return
    unlockBound = true
    const go = () => {
        unlockBound = false
        const c = ensureCtx()
        c?.resume?.().then(syncAmbient).catch(() => {})
    }
    window.addEventListener('pointerdown', go, { once: true })
    window.addEventListener('keydown', go, { once: true })
}

function ready() {
    const c = ensureCtx()
    if (!c) return null
    if (c.state === 'suspended') { c.resume().catch(() => {}); unlockOnGesture() }
    return c.state === 'running' ? c : null
}

// ── 合成小工具 ────────────────────────────────────────────────────
let noiseBuf = null
function noiseBuffer(c) {
    if (noiseBuf) return noiseBuf
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    return noiseBuf
}

// 音符：type 波形、freq 可為 [起, 終]（指數滑音）、t0 起始（秒，相對現在）、dur 長度
function tone(c, bus, { type = 'sine', freq, t0 = 0, dur = 0.3, vol = 0.3, attack = 0.01 }) {
    const o = c.createOscillator()
    const g = c.createGain()
    const t = c.currentTime + t0
    const [f0, f1] = Array.isArray(freq) ? freq : [freq, freq]
    o.type = type
    o.frequency.setValueAtTime(f0, t)
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(vol, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(bus)
    o.start(t)
    o.stop(t + dur + 0.05)
}

// 噪音爆音：filter 為 [type, 頻率]
function burst(c, bus, { t0 = 0, dur = 0.15, vol = 0.3, filter = ['highpass', 1500] }) {
    const s = c.createBufferSource()
    const f = c.createBiquadFilter()
    const g = c.createGain()
    const t = c.currentTime + t0
    s.buffer = noiseBuffer(c)
    f.type = filter[0]
    f.frequency.value = filter[1]
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(f).connect(g).connect(bus)
    s.start(t, Math.random())
    s.stop(t + dur + 0.05)
}

const SFX = {
    // 翻牌 / 紙張
    flip: (c, b) => { burst(c, b, { dur: 0.12, vol: 0.25, filter: ['highpass', 2500] }); tone(c, b, { freq: [500, 260], dur: 0.1, vol: 0.12, type: 'triangle' }) },
    // 點選座位
    select: (c, b) => tone(c, b, { freq: 660, dur: 0.07, vol: 0.12, type: 'triangle' }),
    // 倒數最後五秒
    tick: (c, b) => tone(c, b, { freq: 1200, dur: 0.05, vol: 0.14, type: 'square' }),
    // 入夜：低沉的狼嚎（滑音 + 顫音）
    night: (c, b) => {
        tone(c, b, { freq: [260, 520], dur: 0.7, vol: 0.22, type: 'sawtooth', attack: 0.25 })
        tone(c, b, { freq: [520, 300], t0: 0.7, dur: 1.1, vol: 0.2, type: 'sawtooth', attack: 0.05 })
        tone(c, b, { freq: [262, 150], t0: 0.7, dur: 1.1, vol: 0.1, type: 'sine', attack: 0.05 })
    },
    // 夜晚各回合開場音：只在回合「開始」時播，全員同步、與有沒有行動無關（不洩漏誰有能力、做了什麼）
    // 守衛：盾牌金屬撞擊 + 回響
    step_guard: (c, b) => {
        burst(c, b, { dur: 0.09, vol: 0.35, filter: ['highpass', 3000] })
        tone(c, b, { freq: 392, dur: 0.9, vol: 0.2, type: 'square' })
        tone(c, b, { freq: 588, t0: 0.02, dur: 0.7, vol: 0.12, type: 'triangle' })
        tone(c, b, { freq: 784, t0: 0.02, dur: 0.5, vol: 0.08, type: 'sine' })
    },
    // 狼人：低吼 + 短嚎
    step_wolves: (c, b) => {
        burst(c, b, { dur: 0.5, vol: 0.3, filter: ['lowpass', 260] })
        tone(c, b, { freq: [110, 80], dur: 0.5, vol: 0.28, type: 'sawtooth', attack: 0.08 })
        tone(c, b, { freq: [330, 620], t0: 0.45, dur: 0.5, vol: 0.2, type: 'sawtooth', attack: 0.15 })
        tone(c, b, { freq: [620, 360], t0: 0.95, dur: 0.8, vol: 0.18, type: 'sawtooth', attack: 0.03 })
    },
    // 女巫：藥水冒泡 + 閃光
    step_witch: (c, b) => {
        ;[0, 0.11, 0.2, 0.34, 0.44, 0.55].forEach((t0, i) => tone(c, b, { freq: [260 + i * 70, 520 + i * 110], t0, dur: 0.1, vol: 0.18, type: 'sine' }))
        ;[1319, 1760, 2093].forEach((f, i) => tone(c, b, { freq: f, t0: 0.65 + i * 0.07, dur: 0.5, vol: 0.09, type: 'triangle' }))
    },
    // 預言家：水晶球鈴音
    step_seer: (c, b) => {
        ;[1568, 2093, 2637].forEach((f, i) => tone(c, b, { freq: f, t0: i * 0.12, dur: 1.1, vol: 0.12, type: 'sine', attack: 0.02 }))
        tone(c, b, { freq: [2000, 3000], t0: 0.3, dur: 0.6, vol: 0.05, type: 'sine', attack: 0.2 })
    },
    // 天亮：清亮的上行鈴聲
    dawn: (c, b) => [784, 988, 1319].forEach((f, i) => tone(c, b, { freq: f, t0: i * 0.16, dur: 0.7, vol: 0.2, type: 'triangle' })),
    // 輪到我發言
    turn: (c, b) => { tone(c, b, { freq: 880, dur: 0.18, vol: 0.2, type: 'triangle' }); tone(c, b, { freq: 1175, t0: 0.12, dur: 0.3, vol: 0.2, type: 'triangle' }) },
    // 搗亂者任務：俏皮的兩聲
    prank: (c, b) => { tone(c, b, { freq: [500, 800], dur: 0.12, vol: 0.18, type: 'square' }); tone(c, b, { freq: [800, 500], t0: 0.14, dur: 0.18, vol: 0.18, type: 'square' }) },
    // 過麥：清脆的木魚 + 輕鈴（有人說完、換下一位）
    pass: (c, b) => { tone(c, b, { freq: [900, 520], dur: 0.09, vol: 0.28, type: 'triangle' }); tone(c, b, { freq: 1568, t0: 0.08, dur: 0.45, vol: 0.12, type: 'sine' }) },
    // 入夜前的 3-2-1 緩衝：短促低音（所有人同步）
    count: (c, b) => tone(c, b, { freq: 520, dur: 0.12, vol: 0.22, type: 'triangle' }),
    // 投票階段開始 / 投下票
    vote: (c, b) => { tone(c, b, { freq: [160, 60], dur: 0.25, vol: 0.4 }); burst(c, b, { dur: 0.06, vol: 0.12, filter: ['lowpass', 800] }) },
    // 放逐：沉重的鐘
    exile: (c, b) => { tone(c, b, { freq: 110, dur: 1.4, vol: 0.35 }); tone(c, b, { freq: 165, dur: 1.2, vol: 0.18, type: 'triangle' }) },
    // 獵人開槍
    shot: (c, b) => { burst(c, b, { dur: 0.4, vol: 0.5, filter: ['lowpass', 3000] }); tone(c, b, { freq: [220, 40], dur: 0.35, vol: 0.4 }) },
    // 勝利 / 失敗
    win: (c, b) => [523, 659, 784, 1047].forEach((f, i) => tone(c, b, { freq: f, t0: i * 0.14, dur: 0.6, vol: 0.2, type: 'triangle' })),
    lose: (c, b) => [392, 330, 262, 196].forEach((f, i) => tone(c, b, { freq: f, t0: i * 0.22, dur: 0.8, vol: 0.2, type: 'triangle' })),
}

function play(name) {
    if (!sfxOn.value || sfxVol.value <= 0) return
    const fn = SFX[name]
    const c = ready()
    if (!fn || !c) return
    try { fn(c, sfxBus) } catch { /* 合成失敗不影響遊戲 */ }
}

// ── 環境音 ────────────────────────────────────────────────────────
// 風：低通濾過的噪音；夜晚更低沉。蟲鳴 / 鳥鳴：隨機間隔的短促音
function startAmbient(c, kind) {
    const night = kind === 'night'
    const src = c.createBufferSource()
    const lp = c.createBiquadFilter()
    const g = c.createGain()
    src.buffer = noiseBuffer(c)
    src.loop = true
    lp.type = 'lowpass'
    lp.frequency.value = night ? 380 : 700
    g.gain.value = night ? 0.28 : 0.14
    src.connect(lp).connect(g).connect(ambBus)
    src.start()

    // 風聲緩慢起伏
    const lfo = c.createOscillator()
    const lfoGain = c.createGain()
    lfo.frequency.value = 0.12
    lfoGain.gain.value = night ? 120 : 200
    lfo.connect(lfoGain).connect(lp.frequency)
    lfo.start()

    let timer = null
    const critter = () => {
        if (!ctx || ambient?.kind !== kind) return
        try {
        if (night) {
            // 蟲鳴：一串快速的高頻短音
            const n = 3 + Math.floor(Math.random() * 4)
            for (let i = 0; i < n; i++) tone(c, ambBus, { freq: 4300 + Math.random() * 300, t0: i * 0.09, dur: 0.05, vol: 0.05, type: 'sine' })
        } else {
            // 鳥鳴：兩三個上揚的短音
            const base = 2200 + Math.random() * 900
            const n = 2 + Math.floor(Math.random() * 2)
            for (let i = 0; i < n; i++) tone(c, ambBus, { freq: [base, base * 1.35], t0: i * 0.16, dur: 0.12, vol: 0.06, type: 'sine' })
        }
        } catch { /* 略過 */ }
        timer = setTimeout(critter, 1800 + Math.random() * 3500)
    }
    timer = setTimeout(critter, 800)

    return {
        kind,
        stop() {
            clearTimeout(timer)
            const t = c.currentTime
            g.gain.cancelScheduledValues(t)
            g.gain.setValueAtTime(g.gain.value, t)
            g.gain.linearRampToValueAtTime(0, t + 0.5)
            setTimeout(() => { try { src.stop(); lfo.stop() } catch { /* 已停止 */ } }, 600)
        },
    }
}

function syncAmbient() {
    const want = ambientOn.value && ambientVol.value > 0 ? wantedAmbient : null
    if (ambient && ambient.kind === want) return
    ambient?.stop()
    ambient = null
    if (!want) return
    const c = ready()
    if (!c) return
    ambient = startAmbient(c, want)
}

// kind：'night' | 'day' | null（停止）
function setAmbient(kind) {
    wantedAmbient = kind
    if (kind) { ensureCtx(); unlockOnGesture() }
    syncAmbient()
}

function stopAll() {
    wantedAmbient = null
    syncAmbient()
}

export function useWwSound() {
    return {
        sfxOn, ambientOn, sfxVol, ambientVol, play, setAmbient, stopAll,
        toggleSfx: () => { sfxOn.value = !sfxOn.value },
        toggleAmbient: () => { ambientOn.value = !ambientOn.value },
    }
}
