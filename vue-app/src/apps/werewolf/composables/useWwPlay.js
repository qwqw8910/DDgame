// 月夜村莊 — 3D 營火互動（動作、丟東西、添柴、轉頭、幽靈頻道）的前端狀態。
// 收件人過濾、冷卻、階段限制都由後端決定（server/werewolf/interactions.js）；這裡只管「我現在能不能按」的介面狀態與收到事件的呈現資料。
// 2D 與 3D 共用同一份：fx（短暫的事件）、stains（番茄汁）、gazes（誰在看誰）。
import { ref, reactive, computed, watch, onUnmounted } from 'vue'
import { COOLDOWN_MS } from '../data/play.js'

const FX_TTL = 2400
const STAIN_TTL = 10000

export function useWwPlay({ view, phase, me, myId, roomState, inPrelude, seatById, isSpeaker, api, showToast }) {
    const aim = ref(null)                // { kind: 'throw', item } | { kind: 'emote', name: 'point' }
    const fx = ref([])                   // 最近的事件（動作、丟東西、添柴），約 2.4 秒後移除
    const stains = reactive({})          // 被番茄砸中、臉上有汁的座位 id（約 10 秒）
    const gazes = reactive({})           // 轉頭同步：from → 目標座位 id | null
    const ghostLog = ref([])             // 幽靈頻道：歷史來自 me.ghostChat（重連也拿得回來），即時訊息由 ww:ix 補上
    const last = reactive({ emote: 0, throw: 0, fuel: 0 })
    const now = ref(Date.now())
    let seq = 0
    let tick = null
    const timers = new Set()
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }

    // 我現在能用的互動：full 全部 / emote 只有動作（遺言者、幽靈）/ wolf 狼人夜晚（點頭搖頭指人）/ ghost 幽靈（動作 + 幽靈頻道）/ none
    const mode = computed(() => {
        if (!view.value || !api) return 'none'
        const p = phase.value
        if (roomState.isSpectator) return 'none'
        if (p === 'lobby') return 'full'
        if (p === 'dealing') return 'none'
        const m = me.value
        if (!m) return 'none'
        if (p === 'finished') return 'full'
        if (!m.alive) {
            if ((p === 'lastwords' || p === 'hunter') && view.value.actorId === myId.value) return 'emote'
            return m.ghost ? 'ghost' : 'none'
        }
        if (p === 'night') return !inPrelude.value && m.prompt?.step === 'wolves' ? 'wolf' : 'none'
        return 'full'
    })
    const throwMode = computed(() => view.value?.settings?.throwMode ?? 'all')
    const canThrow = computed(() => mode.value === 'full' && (phase.value === 'lobby' || throwMode.value !== 'off'))
    const canFuel = computed(() => mode.value === 'full')
    const canGaze = computed(() => mode.value !== 'none')
    const isGhostMe = computed(() => !!me.value?.ghost)

    // ── 冷卻（體驗用；真正的冷卻在後端）──────────────────────────
    function remaining(kind) { return Math.max(0, last[kind] + COOLDOWN_MS[kind] - now.value) }
    function startTick() {
        if (tick) return
        tick = setInterval(() => {
            now.value = Date.now()
            if (!remaining('emote') && !remaining('throw') && !remaining('fuel')) { clearInterval(tick); tick = null }
        }, 100)
    }
    function mark(kind) { last[kind] = Date.now(); now.value = last[kind]; startTick() }

    // ── 送出 ──────────────────────────────────────────────────
    function doEmote(name, needsTarget) {
        if (mode.value === 'none' || remaining('emote')) return
        if (needsTarget) { aim.value = { kind: 'emote', name }; return }
        api.sendEmote(name); mark('emote')
    }
    function startThrow(item) {
        if (!canThrow.value || remaining('throw')) return
        aim.value = { kind: 'throw', item }
    }
    function doFuel() {
        if (!canFuel.value || remaining('fuel')) return
        api.sendFuel(); mark('fuel')
    }
    function cancelAim() { aim.value = null }
    // 在選目標時點了座位。回傳 true 表示這次點擊已被「選目標」吃掉（不要再當成一般選座位）
    function aimAt(id) {
        const a = aim.value
        if (!a) return false
        if (id === myId.value) { showToast?.('不能選自己', 'info'); return true }
        const s = seatById.value[id]
        if (phase.value !== 'lobby' && (!s || (!s.alive && view.value?.actorId !== id))) { showToast?.('這個人已經出局了', 'info'); return true }
        if (a.kind === 'throw') {
            if (phase.value !== 'lobby' && throwMode.value === 'no-speaker' && (isSpeaker(id) || view.value?.actorId === id)) {
                showToast?.('房主設定：不能丟正在發言的人', 'info'); return true
            }
            if (remaining('throw')) { aim.value = null; return true }
            api.sendThrow(a.item, id); mark('throw')
        } else {
            if (remaining('emote')) { aim.value = null; return true }
            api.sendEmote(a.name, id); mark('emote')
        }
        aim.value = null
        return true
    }
    let lastGaze
    function sendGaze(target) {
        if (!canGaze.value || target === lastGaze) return
        lastGaze = target
        api.sendHead(target)
    }
    function sendGhostChat(text) {
        const t = String(text ?? '').trim()
        if (!t || !isGhostMe.value) return
        api.sendGhostChat(t)
    }

    // ── 收到 ──────────────────────────────────────────────────
    function onEvent(ev) {
        if (ev.kind === 'head') { gazes[ev.from] = ev.target ?? null; return }
        if (ev.kind === 'ghost-chat') {
            if (!ghostLog.value.some(m => m.n === ev.id)) ghostLog.value = [...ghostLog.value.slice(-59), { n: ev.id, from: ev.from, text: ev.text }]
            return
        }
        const e = { ...ev, n: ++seq }
        fx.value = [...fx.value.slice(-11), e]
        later(() => { fx.value = fx.value.filter(x => x.n !== e.n) }, FX_TTL)
        if (ev.kind === 'throw' && ev.item === 'tomato') {
            stains[ev.target] = true
            later(() => { delete stains[ev.target] }, STAIN_TTL)
        }
    }
    const off = api?.onInteraction?.(onEvent)
    onUnmounted(() => { off?.(); clearInterval(tick); timers.forEach(clearTimeout) })

    // 換階段或不能互動時：取消選目標、清掉轉頭
    watch([mode, phase], () => { aim.value = null; lastGaze = undefined })
    watch(phase, () => { for (const k of Object.keys(gazes)) delete gazes[k] })
    watch(() => me.value?.ghostChat, (arr) => { if (arr) ghostLog.value = arr.map(m => ({ n: m.id, from: m.from, text: m.text })) }, { immediate: true })
    watch(() => view.value?.gameNo, () => { ghostLog.value = []; for (const k of Object.keys(stains)) delete stains[k] })

    return { aim, fx, stains, gazes, ghostLog, now, mode, canThrow, canFuel, canGaze, isGhostMe, throwMode, remaining, doEmote, startThrow, doFuel, cancelAim, aimAt, sendGaze, sendGhostChat }
}
