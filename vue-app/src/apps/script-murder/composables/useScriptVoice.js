// 劇本殺 — TTS 主持：用瀏覽器內建的語音合成（speechSynthesis）念旁白與手冊，不需要音檔
// 作法同月夜村莊的 useWwVoice：挑繁中語音、開關與音量存在 localStorage、不支援就安靜略過。
// 差別：旁白是好幾段，要依序念完（佇列），而不是新的一句打斷上一句。
import { ref, watch } from 'vue'

const KEY = 'sm-voice'
const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'

function loadPrefs() {
    const base = { on: true, vol: 0.9, rate: 0.95 }
    try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } }
    catch { return base }
}
const clamp = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d)
const prefs = loadPrefs()
const voiceOn = ref(!!prefs.on)
const voiceVol = ref(clamp(prefs.vol, 0, 1, 0.9))
const voiceRate = ref(clamp(prefs.rate, 0.6, 1.4, 0.95))
const speaking = ref(false)
const speakingKey = ref('')   // 目前在念哪一段（給畫面高亮用）

watch([voiceOn, voiceVol, voiceRate], () => {
    try { localStorage.setItem(KEY, JSON.stringify({ on: voiceOn.value, vol: voiceVol.value, rate: voiceRate.value })) } catch { /* 略過 */ }
    if (!voiceOn.value || voiceVol.value <= 0) stop()
})

let voice = null
function pickVoice() {
    if (!supported) return
    const zh = window.speechSynthesis.getVoices().filter(v => /^zh|^cmn/i.test(v.lang))
    voice = zh.find(v => /TW|Hant/i.test(v.lang)) ?? zh.find(v => /HK/i.test(v.lang)) ?? zh[0] ?? null
}
if (supported) {
    pickVoice()
    window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice)
}

let session = 0

/**
 * 依序念一串段落；新的呼叫會取消還沒念完的上一串。
 * @param {{ key: string, text: string }[] | string[]} parts
 * @param {{ force?: boolean }} [opt] force：就算關閉自動旁白也念（手冊的「朗讀」按鈕）
 */
function speak(parts, { force = false } = {}) {
    if (!supported || (!voiceOn.value && !force) || voiceVol.value <= 0) return
    const list = parts.map((p, i) => (typeof p === 'string' ? { key: String(i), text: p } : p)).filter(p => p.text)
    if (!list.length) return
    const synth = window.speechSynthesis
    synth.cancel()
    const my = ++session
    speaking.value = true
    list.forEach((p, i) => {
        const u = new window.SpeechSynthesisUtterance(p.text)
        u.lang = voice?.lang ?? 'zh-TW'
        if (voice) u.voice = voice
        u.rate = voiceRate.value
        u.pitch = 0.95
        u.volume = voiceVol.value
        u.onstart = () => { if (my === session) speakingKey.value = p.key }
        if (i === list.length - 1) {
            u.onend = u.onerror = () => { if (my === session) { speaking.value = false; speakingKey.value = '' } }
        }
        synth.speak(u)
    })
}

function stop() {
    session++
    speaking.value = false
    speakingKey.value = ''
    if (supported) window.speechSynthesis.cancel()
}

export function useScriptVoice() {
    return { voiceSupported: supported, voiceOn, voiceVol, voiceRate, speaking, speakingKey, speak, stop }
}
