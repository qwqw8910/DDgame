// ================================================================
//  音效＋環境音（Web Audio 即時合成，不需要音檔），兩個頻道各自有開關與音量
//
//  只需要短音效、不需要環境音的遊戲用 createSfxEngine.js 就好。
//
//    export const sound = createSoundscape({
//      prefKey: 'my-sound',
//      sounds:   { click: ({ tone }) => tone({ freq: [900, 600], dur: 0.06 }) },
//      ambients: { rain: (ctx, out, { noiseBuffer }) => [節點…] },   // 回傳要 start／stop 的音源
//                 // 有計時器之類要收尾的，改回傳 { sources: [節點…], stop: () => clearTimeout(timer) }
//    })
//    sound.play('click'); sound.setAmbient('rain'); sound.setAmbient(null)
//
//  偏好存 localStorage；瀏覽器不讓自動出聲時，等使用者第一次操作再補播環境音；分頁在背景時暫停。
// ================================================================
import { ref, watch } from 'vue'

const clamp01 = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 0.5)
const DEFAULTS = { sfx: true, ambient: true, sfxVol: 0.6, ambientVol: 0.4 }
const SAME_SOUND_GAP = 90 // 同一個音效最短間隔（毫秒），一次觸發好幾個時不要疊成一團

/**
 * @param {object} spec
 * @param {string} spec.prefKey   localStorage key
 * @param {Record<string, (synth: { tone, burst }, opts?: any) => void>} spec.sounds  短音效
 * @param {Record<string, (ctx: AudioContext, out: GainNode, tools: { noiseBuffer: () => AudioBuffer, tone, burst }) => AudioScheduledSourceNode[] | { sources: AudioScheduledSourceNode[], stop?: () => void }>} [spec.ambients]
 *   tools 的 tone／burst 用法跟短音效一樣，但走環境音頻道（音量、開關、淡出都跟著環境音）
 * @param {object} [spec.defaults]          偏好預設值（sfx、ambient、sfxVol、ambientVol）
 * @param {string} [spec.confirmSound='click'] 打開音效時的確認音
 * @param {boolean} [spec.compress=true]    輸出經過壓縮器，重音疊在環境音上不爆音
 * @param {number} [spec.fadeIn=2]          環境音淡入秒數
 * @param {number} [spec.fadeOut=0.8]       環境音淡出秒數
 */
export function createSoundscape({
    prefKey, sounds, ambients = {}, defaults = {}, confirmSound = 'click', compress = true, fadeIn = 2, fadeOut = 0.8,
}) {
    function loadPrefs() {
        const base = { ...DEFAULTS, ...defaults }
        try { return { ...base, ...JSON.parse(localStorage.getItem(prefKey) ?? '{}') } }
        catch { return base }
    }
    const prefs = loadPrefs()
    const sfxOn = ref(!!prefs.sfx)
    const ambientOn = ref(!!prefs.ambient)
    const sfxVol = ref(clamp01(prefs.sfxVol))
    const ambientVol = ref(clamp01(prefs.ambientVol))

    let ctx = null
    let sfxBus = null
    let ambBus = null
    let ambient = null       // { kind, stop() }
    let wantedAmbient = null // 想播的種類；被瀏覽器擋住時先記著
    let unlockBound = false

    watch([sfxOn, ambientOn, sfxVol, ambientVol], () => {
        try {
            localStorage.setItem(prefKey, JSON.stringify({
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
        let output = ctx.destination
        if (compress) {
            output = ctx.createDynamicsCompressor()
            output.threshold.value = -12
            output.ratio.value = 4
            output.connect(ctx.destination)
        }
        sfxBus = ctx.createGain()
        ambBus = ctx.createGain()
        sfxBus.gain.value = 0
        ambBus.gain.value = 0
        sfxBus.connect(output)
        ambBus.connect(output)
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
    function noiseBuffer() {
        if (noiseBuf) return noiseBuf
        const c = ctx
        noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
        const d = noiseBuf.getChannelData(0)
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
        return noiseBuf
    }

    // 以下兩個的 bus 是要接到的頻道（短音效或環境音）
    // 音符：freq 可為 [起, 終]（指數滑音）、t0 起始（秒，相對現在）
    function tone(bus, { type = 'sine', freq, t0 = 0, dur = 0.3, vol = 0.3, attack = 0.01 }) {
        const c = ctx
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
    function burst(bus, { t0 = 0, dur = 0.15, vol = 0.3, attack = 0.004, filter = ['highpass', 1500], q = 0.8 }) {
        const c = ctx
        const s = c.createBufferSource()
        const f = c.createBiquadFilter()
        const g = c.createGain()
        const t = c.currentTime + t0
        s.buffer = noiseBuffer()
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

    const synth = { tone: spec => tone(sfxBus, spec), burst: spec => burst(sfxBus, spec) }
    const lastPlayed = {}
    function play(name, opts) {
        if (!sfxOn.value || sfxVol.value <= 0) return
        const fn = sounds[name]
        if (!fn || !ready()) return
        const now = performance.now()
        if (now - (lastPlayed[name] ?? 0) < SAME_SOUND_GAP) return
        lastPlayed[name] = now
        try { fn(synth, opts) } catch { /* 合成失敗不影響遊戲 */ }
    }

    // ── 環境音 ────────────────────────────────────────────────────
    function startAmbient(c, kind) {
        const out = c.createGain()
        out.gain.setValueAtTime(0, c.currentTime)
        out.gain.linearRampToValueAtTime(1, c.currentTime + fadeIn)
        out.connect(ambBus)
        const made = ambients[kind](c, out, { noiseBuffer, tone: spec => tone(out, spec), burst: spec => burst(out, spec) })
        const { sources, stop: cleanup } = Array.isArray(made) ? { sources: made } : made
        sources.forEach(n => n.start())
        return {
            kind,
            stop() {
                cleanup?.()
                const t = c.currentTime
                out.gain.cancelScheduledValues(t)
                out.gain.setValueAtTime(out.gain.value, t)
                out.gain.linearRampToValueAtTime(0, t + fadeOut)
                setTimeout(() => {
                    try { sources.forEach(n => n.stop()) } catch { /* 已停止 */ }
                    out.disconnect()
                }, fadeOut * 1000 + 100)
            },
        }
    }

    function syncAmbient() {
        const want = ambientOn.value && ambientVol.value > 0 ? wantedAmbient : null
        if (ambient && ambient.kind === want) return
        ambient?.stop()
        ambient = null
        if (!want || !ambients[want]) return
        const c = ready()
        if (!c) return
        ambient = startAmbient(c, want)
    }

    // kind：ambients 的 key，null＝停止
    function setAmbient(kind) {
        wantedAmbient = kind
        if (kind) { ensureCtx(); unlockOnGesture() }
        syncAmbient()
    }

    function stopAll() {
        wantedAmbient = null
        syncAmbient()
    }

    // 打開音效時播一聲確認（同時也是使用者操作，順便解鎖音訊）
    const confirmSfx = () => { ensureCtx()?.resume?.().then(() => play(confirmSound)).catch(() => {}) }

    return { sfxOn, ambientOn, sfxVol, ambientVol, play, setAmbient, stopAll, confirmSfx }
}
