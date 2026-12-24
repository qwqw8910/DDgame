// 劇本殺 — 音效／環境音（Web Audio 即時合成，不需要任何音檔）
// 兩個頻道各自有開關與 0~1 音量，偏好存在 localStorage（做法同月夜村莊 useWwSound）：
//   音效 sfx：翻線索的紙張聲、討論剩 1 分鐘的時鐘滴答、揭曉真相的重音
//   環境音 ambient：辦公室低噪音（空調低頻 + 日光燈嗡聲），只在遊戲進行中播
// 注意：音效只能依「自己看得到的事」或「全員同步的階段」觸發，不能因為別人翻了什麼而出聲，免得洩漏資訊。
import { ref, watch } from 'vue'

const KEY = 'sm-sound'
function loadPrefs() {
    const base = { sfx: true, ambient: true, sfxVol: 0.6, ambientVol: 0.4 }
    try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } }
    catch { return base }
}

const clamp01 = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 0.5)
const prefs = loadPrefs()
const sfxOn = ref(!!prefs.sfx)
const ambientOn = ref(!!prefs.ambient)
const sfxVol = ref(clamp01(prefs.sfxVol))
const ambientVol = ref(clamp01(prefs.ambientVol))

let ctx = null
let sfxBus = null
let ambBus = null
let ambient = null       // { kind, stop() }
let wantedAmbient = null // 'office' | null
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
    if (!ctx) return
    const t = ctx.currentTime
    sfxBus?.gain.setTargetAtTime(sfxOn.value ? sfxVol.value : 0, t, 0.03)
    ambBus?.gain.setTargetAtTime(ambientOn.value ? ambientVol.value : 0, t, 0.1)
}

function onVisibility() {
    if (!ctx) return
    if (document.hidden) ctx.suspend().catch(() => {})
    else ctx.resume().catch(() => {})
}

function ensureCtx() {
    if (ctx) return ctx
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!AC) return null
    ctx = new AC()
    // 重音疊在環境音上不爆音
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -12
    comp.ratio.value = 4
    comp.connect(ctx.destination)
    sfxBus = ctx.createGain()
    ambBus = ctx.createGain()
    sfxBus.gain.value = 0
    ambBus.gain.value = 0
    sfxBus.connect(comp)
    ambBus.connect(comp)
    // 分頁在背景時暫停音訊（省電、不吵），回來再繼續
    document.addEventListener('visibilitychange', onVisibility)
    applyVolumes()
    return ctx
}

// 瀏覽器在使用者互動前不讓 AudioContext 出聲：等第一次點擊再解鎖並補播環境音
function unlockOnGesture() {
    if (unlockBound || typeof window === 'undefined') return
    unlockBound = true
    const go = () => {
        unlockBound = false
        window.removeEventListener('pointerdown', go)
        window.removeEventListener('keydown', go)
        ensureCtx()?.resume?.().then(syncAmbient).catch(() => {})
    }
    window.addEventListener('pointerdown', go)
    window.addEventListener('keydown', go)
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

// 音符：freq 可為 [起, 終]（指數滑音）、t0 起始（秒，相對現在）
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

// 噪音：filter 為 [type, 頻率起, 頻率終?]
function burst(c, bus, { t0 = 0, dur = 0.15, vol = 0.3, attack = 0.004, filter = ['highpass', 1500], q = 0.8 }) {
    const s = c.createBufferSource()
    const f = c.createBiquadFilter()
    const g = c.createGain()
    const t = c.currentTime + t0
    s.buffer = noiseBuffer(c)
    f.type = filter[0]
    f.Q.value = q
    f.frequency.setValueAtTime(filter[1], t)
    if (filter[2]) f.frequency.exponentialRampToValueAtTime(filter[2], t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(vol, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(f).connect(g).connect(bus)
    s.start(t, Math.random())
    s.stop(t + dur + 0.05)
}

const SFX = {
    // 翻線索：紙張抽出的沙沙聲（帶通掃頻）+ 落在桌上的輕拍
    paper: (c, b) => {
        burst(c, b, { dur: 0.22, vol: 0.22, attack: 0.03, filter: ['bandpass', 1800, 5200], q: 0.7 })
        burst(c, b, { t0: 0.05, dur: 0.16, vol: 0.12, attack: 0.02, filter: ['bandpass', 4200, 2600], q: 1.2 })
        burst(c, b, { t0: 0.2, dur: 0.07, vol: 0.18, filter: ['lowpass', 900] })
    },
    // 時鐘：滴、答交替（opts.tock 決定哪一聲），木質短促
    tick: (c, b, { tock = false } = {}) => {
        const f = tock ? 1500 : 2000
        burst(c, b, { dur: 0.025, vol: 0.2, attack: 0.001, filter: ['bandpass', f * 1.6], q: 6 })
        tone(c, b, { freq: f, dur: 0.035, vol: 0.06, type: 'triangle', attack: 0.001 })
    },
    // 揭曉兇手：低沉的鼓擊 + 不和諧弦樂和弦長尾
    sting: (c, b) => {
        burst(c, b, { dur: 0.9, vol: 0.5, attack: 0.005, filter: ['lowpass', 500, 60] })
        tone(c, b, { freq: [90, 38], dur: 1.2, vol: 0.55, attack: 0.005 })
        ;[146.8, 155.6, 220, 311.1].forEach((f, i) => tone(c, b, { freq: f, t0: 0.04, dur: 2.6 - i * 0.2, vol: 0.07, type: 'sawtooth', attack: 0.06 }))
        tone(c, b, { freq: 1244, t0: 0.05, dur: 1.8, vol: 0.03, type: 'sine', attack: 0.3 })
    },
    // 輪到你發言：兩聲柔和的鐘（上行五度），提醒但不刺耳
    turn: (c, b) => {
        tone(c, b, { freq: 659.3, dur: 0.9, vol: 0.12, type: 'sine', attack: 0.01 })
        tone(c, b, { freq: 987.8, t0: 0.16, dur: 1.1, vol: 0.1, type: 'sine', attack: 0.01 })
        tone(c, b, { freq: 1975.5, t0: 0.16, dur: 0.5, vol: 0.02, type: 'sine', attack: 0.01 })
    },
    // 開票：一張票落下的輕響
    ballot: (c, b) => {
        burst(c, b, { dur: 0.06, vol: 0.16, filter: ['bandpass', 2400], q: 2 })
        tone(c, b, { freq: [520, 440], dur: 0.12, vol: 0.06, type: 'triangle', attack: 0.002 })
    },
    // 打開聲音時的確認音
    click: (c, b) => tone(c, b, { freq: [900, 600], dur: 0.06, vol: 0.12, type: 'triangle' }),
}

const lastPlayed = {}
function play(name, opts) {
    if (!sfxOn.value || sfxVol.value <= 0) return
    const fn = SFX[name]
    const c = ready()
    if (!fn || !c) return
    // 同一個音效一次翻好幾張卡時不要疊成一團
    const now = performance.now()
    if (now - (lastPlayed[name] ?? 0) < 90) return
    lastPlayed[name] = now
    try { fn(c, sfxBus, opts) } catch { /* 合成失敗不影響遊戲 */ }
}

// ── 環境音：辦公室低噪音 ──────────────────────────────────────────
// 空調低頻（低通的噪音，緩慢起伏）+ 日光燈 120Hz 嗡聲 + 很淡的高頻送風聲
function startOffice(c) {
    const out = c.createGain()
    out.gain.setValueAtTime(0, c.currentTime)
    out.gain.linearRampToValueAtTime(1, c.currentTime + 2)
    out.connect(ambBus)

    const src = c.createBufferSource()
    src.buffer = noiseBuffer(c)
    src.loop = true
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 260
    const lpGain = c.createGain()
    lpGain.gain.value = 0.32
    src.connect(lp).connect(lpGain).connect(out)

    const hp = c.createBiquadFilter()
    hp.type = 'bandpass'
    hp.frequency.value = 3000
    hp.Q.value = 0.5
    const hiss = c.createGain()
    hiss.gain.value = 0.012
    src.connect(hp).connect(hiss).connect(out)

    // 空調氣流慢慢起伏
    const lfo = c.createOscillator()
    const lfoGain = c.createGain()
    lfo.frequency.value = 0.07
    lfoGain.gain.value = 70
    lfo.connect(lfoGain).connect(lp.frequency)

    const hum = c.createOscillator()
    hum.frequency.value = 120
    const hum2 = c.createOscillator()
    hum2.frequency.value = 240
    const humGain = c.createGain()
    humGain.gain.value = 0.012
    const hum2Gain = c.createGain()
    hum2Gain.gain.value = 0.004
    hum.connect(humGain).connect(out)
    hum2.connect(hum2Gain).connect(out)

    src.start()
    lfo.start()
    hum.start()
    hum2.start()

    return {
        kind: 'office',
        stop() {
            const t = c.currentTime
            out.gain.cancelScheduledValues(t)
            out.gain.setValueAtTime(out.gain.value, t)
            out.gain.linearRampToValueAtTime(0, t + 0.8)
            setTimeout(() => {
                try { src.stop(); lfo.stop(); hum.stop(); hum2.stop() } catch { /* 已停止 */ }
                out.disconnect()
            }, 900)
        },
    }
}

const AMBIENTS = { office: startOffice }

function syncAmbient() {
    const want = ambientOn.value && ambientVol.value > 0 ? wantedAmbient : null
    if (ambient && ambient.kind === want) return
    ambient?.stop()
    ambient = null
    if (!want || !AMBIENTS[want]) return
    const c = ready()
    if (!c) return
    ambient = AMBIENTS[want](c)
}

// kind：'office' | null（停止）
function setAmbient(kind) {
    wantedAmbient = kind
    if (kind) { ensureCtx(); unlockOnGesture() }
    syncAmbient()
}

function stopAll() {
    wantedAmbient = null
    syncAmbient()
}

export function useSmSound() {
    return {
        sfxOn, ambientOn, sfxVol, ambientVol, play, setAmbient, stopAll,
        // 打開音效時播一聲確認（同時也是使用者操作，順便解鎖音訊）
        confirmSfx: () => { ensureCtx()?.resume?.().then(() => play('click')).catch(() => {}) },
    }
}
