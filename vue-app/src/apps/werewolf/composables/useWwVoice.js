// 月夜村莊 — 法官語音：用瀏覽器內建的語音合成（speechSynthesis）念出主持台詞，不需要任何音檔
// 只念「全員一樣」的公開台詞（階段橫幅、天亮結果、放逐結果），絕不能依角色的行動而不同，否則會洩漏誰有能力。
// 開關與音量存在 localStorage；瀏覽器不支援或找不到中文語音時就安靜略過。
import { ref, watch } from 'vue'

const KEY = 'ww-voice'
const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'

function loadPrefs() {
    const base = { on: true, vol: 0.9 }
    try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } }
    catch { return base }
}
const clamp01 = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 1)
const prefs = loadPrefs()
const voiceOn = ref(!!prefs.on)
const voiceVol = ref(clamp01(prefs.vol))

watch([voiceOn, voiceVol], () => {
    try { localStorage.setItem(KEY, JSON.stringify({ on: voiceOn.value, vol: voiceVol.value })) } catch { /* 略過 */ }
    if (!voiceOn.value || voiceVol.value <= 0) stop()
})

// 語音清單在部分瀏覽器是非同步載入的：等 voiceschanged 再挑一次
let voice = null
function pickVoice() {
    if (!supported) return
    const list = window.speechSynthesis.getVoices()
    const zh = list.filter(v => /^zh|^cmn/i.test(v.lang))
    voice = zh.find(v => /TW|Hant/i.test(v.lang)) ?? zh.find(v => /HK/i.test(v.lang)) ?? zh[0] ?? null
}
if (supported) {
    pickVoice()
    window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice)
}

// 念一句：新的一句會打斷還沒念完的上一句（階段切換很快時只念最新的）
function say(text) {
    if (!supported || !text || !voiceOn.value || voiceVol.value <= 0) return
    const synth = window.speechSynthesis
    synth.cancel()
    const u = new window.SpeechSynthesisUtterance(text)
    u.lang = voice?.lang ?? 'zh-TW'
    if (voice) u.voice = voice
    u.rate = 0.95
    u.pitch = 0.9
    u.volume = voiceVol.value
    synth.speak(u)
}

function stop() { if (supported) window.speechSynthesis.cancel() }

export function useWwVoice() {
    return { voiceSupported: supported, voiceOn, voiceVol, say, stop }
}
