<template>
    <!--
      同機 2～4 人（完全離線）：設定 → 各區選角色、按準備 → 倒數 → 同時競跑（落後出畫面淘汰）
      → 回合結算（剩 1 人得 1 分；同時出局平手重賽）→ 先到 N 分賽末頒獎。
    -->
    <div class="fixed inset-0 overflow-hidden overscroll-none bg-canvas font-text text-ink select-none"
        :class="phase === 'setup' ? '' : 'touch-none'">

        <!-- ── 設定（直向也可以） ── -->
        <div v-if="phase === 'setup'" class="h-full overflow-y-auto">
            <div class="mx-auto max-w-xl px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(40px,env(safe-area-inset-bottom))] sm:px-8">
                <RouterLink :to="{ name: 'gravity-run' }" class="gr-btn-icon" aria-label="回到重力跑者入口" title="回入口">
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-5"><path d="M15 5l-7 7 7 7" /></svg>
                </RouterLink>
                <h1 class="mt-6 mb-1 font-display text-[clamp(32px,7vw,48px)] leading-tight font-normal">同機多人</h1>
                <p class="m-0 mb-6 text-base text-ink-muted">一支手機橫放，每人按自己那一塊。最後活著的人得 1 分。</p>

                <div class="flex flex-col gap-5 rounded-tile bg-raised p-5 shadow-(--shadow-tile)">
                    <fieldset class="m-0 border-0 p-0">
                        <legend class="mb-2 p-0 text-base text-ink">人數</legend>
                        <div class="grid grid-cols-3 gap-2">
                            <button v-for="n in [2, 3, 4]" :key="n" type="button" :aria-pressed="count === n" @click="setCount(n)"
                                class="gr-btn-seg">{{ n }} 人</button>
                        </div>
                    </fieldset>
                    <fieldset v-if="count === 4" class="m-0 border-0 p-0">
                        <legend class="mb-2 p-0 text-base text-ink">4 人觸控區</legend>
                        <div class="grid grid-cols-2 gap-2">
                            <button type="button" :aria-pressed="settings.layout4 === 'quad'" @click="settings.layout4 = 'quad'" class="gr-btn-seg">田字四格</button>
                            <button type="button" :aria-pressed="settings.layout4 === 'columns'" @click="settings.layout4 = 'columns'" class="gr-btn-seg">直切四欄</button>
                        </div>
                    </fieldset>
                    <fieldset class="m-0 border-0 p-0">
                        <legend class="mb-2 p-0 text-base text-ink">先拿到幾分獲勝</legend>
                        <div class="grid grid-cols-3 gap-2">
                            <button v-for="n in LOCAL.targetScoreOptions" :key="n" type="button" :aria-pressed="settings.targetScore === n"
                                @click="settings.targetScore = n" class="gr-btn-seg">{{ n }} 分</button>
                        </div>
                    </fieldset>
                    <div>
                        <label for="gr-opacity" class="block text-base text-ink">觸控區底色深淺</label>
                        <input id="gr-opacity" v-model.number="settings.zoneOpacity" type="range" min="0" max="0.4" step="0.02" class="mt-2 w-full accent-(--color-brand)" />
                    </div>
                    <label class="flex cursor-pointer items-center justify-between gap-3 text-base">
                        <span>觸控區顯示頭像與名稱</span>
                        <input v-model="settings.showAvatars" type="checkbox" class="size-5 accent-(--color-brand)" />
                    </label>
                    <label class="flex cursor-pointer items-center justify-between gap-3 text-base">
                        <span>點擊震動（支援的手機）</span>
                        <input v-model="settings.vibrate" type="checkbox" class="size-5 accent-(--color-brand)" />
                    </label>
                    <button type="button" class="gr-btn-primary" @click="goPick">選角色</button>
                </div>
                <ul class="mt-6 mb-0 flex list-disc flex-col gap-1.5 pl-5 text-base leading-relaxed text-ink-muted">
                    <li>建議先關掉手機的「手勢導覽」或用全螢幕，避免邊緣滑動跳出遊戲。</li>
                    <li>每人一根手指，按自己那塊的任何地方就翻轉；同一塊放兩指只算一次。</li>
                    <li>電腦上測試：P1～P4 分別按 {{ LOCAL_KEYS.map(k => k[1]).join(' / ') }}。</li>
                </ul>
            </div>
        </div>

        <!-- ── 賽道與觸控區 ── -->
        <template v-else>
            <RunCanvas @ready="onReady" @resize="onResize" />
            <TapZones :players="zonePlayers" :layout4="settings.layout4" :opacity="phase === 'pick' ? Math.max(0.1, settings.zoneOpacity) : settings.zoneOpacity"
                :show-avatars="settings.showAvatars" :vibrate="settings.vibrate" :active="phase === 'running'" @flip="onFlip">
                <template v-if="phase === 'pick'" #zone="{ index }">
                    <div class="flex h-full flex-col justify-center gap-2 bg-canvas/80 px-3 py-2" data-no-flip>
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-lg font-semibold" :style="{ color: zonePlayers[index].color }">{{ zonePlayers[index].label }}</span>
                            <button type="button" :aria-pressed="picks[index].ready" @click="toggleReady(index)"
                                class="h-9 cursor-pointer rounded-full border-0 px-4 text-base font-medium transition-[background-color,scale] duration-150 ease-soft active:scale-95 focus-visible:outline-2 focus-visible:outline-brand"
                                :class="picks[index].ready ? 'bg-success text-white' : 'bg-brand text-on-brand'">
                                {{ picks[index].ready ? '已準備 ✓' : '準備' }}
                            </button>
                        </div>
                        <CharacterPicker :model-value="picks[index]" @update:model-value="v => setPick(index, v)" compact :taken="takenFor(index)" :who="`${zonePlayers[index].label} `" />
                    </div>
                </template>
            </TapZones>
            <RunHud mode="local" :show-pause="phase === 'running' || phase === 'countdown'" :debug="debugText" @pause="pause" />

            <!-- 選角色階段：中央小工具列（離開／全部準備） -->
            <div v-if="phase === 'pick'" class="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 gap-2" data-no-flip>
                <button type="button" class="gr-btn-icon" aria-label="回設定" title="回設定" @click="toSetup">
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-5"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
            </div>

            <!-- 倒數 -->
            <div v-if="phase === 'countdown'" class="pointer-events-none absolute inset-0 grid place-items-center" aria-live="assertive">
                <p :key="countdownNum" class="m-0 animate-pop-in font-display text-[clamp(64px,16vh,120px)] leading-none text-ink">{{ countdownNum || 'GO' }}</p>
            </div>

            <!-- 回合／賽末結算 -->
            <ScoreBoard v-if="phase === 'round' || phase === 'match'" :players="boardPlayers" :ranking="roundResult.ranking"
                :winner="phase === 'match' ? matchWinner : roundResult.winner" :draw="phase === 'round' && roundResult.draw"
                :round="round" :target="settings.targetScore" :match-over="phase === 'match'" :awards="awards"
                @rematch="rematch" @repick="toPick" @exit="exitToLobby" @award="playSfx('round')" />

            <!-- 暫停 -->
            <div v-if="phase === 'paused'" class="absolute inset-0 grid place-items-center bg-canvas/70 p-4" data-no-flip>
                <section class="w-[min(90vw,22rem)] rounded-tile bg-raised p-5 shadow-(--shadow-tile)" aria-label="暫停">
                    <h2 class="m-0 mb-4 font-display text-[28px] font-normal">暫停中</h2>
                    <div class="flex flex-col gap-2">
                        <button type="button" class="gr-btn-primary" @click="resume">繼續</button>
                        <button type="button" class="gr-btn-ghost" @click="toggleSfxMute">{{ isSfxMuted ? '開啟音效' : '關閉音效' }}</button>
                        <button type="button" class="gr-btn-ghost" @click="exitMatch">結束比賽</button>
                    </div>
                </section>
            </div>

            <!-- 強制橫向 -->
            <div v-if="portrait" class="absolute inset-0 grid place-items-center bg-canvas p-6 text-center" data-no-flip>
                <div>
                    <svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" class="mx-auto size-16 text-ink-muted"><rect x="14" y="6" width="20" height="36" rx="3" /><path d="M40 20a14 14 0 0 1-6 14M34 34l1 -5M34 34l-5 0" stroke-linecap="round" /></svg>
                    <p class="m-0 mt-4 font-display text-2xl">請把手機轉成橫向</p>
                    <p class="m-0 mt-2 text-base text-ink-muted">同機多人需要橫向，大家才有各自的觸控區</p>
                </div>
            </div>
        </template>
    </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import RunCanvas from '../components/RunCanvas.vue'
import TapZones from '../components/TapZones.vue'
import RunHud from '../components/RunHud.vue'
import CharacterPicker from '../components/CharacterPicker.vue'
import ScoreBoard from '../components/ScoreBoard.vue'
import { useRunLoop } from '../composables/useRunLoop.js'
import { useRunSfx } from '../composables/useRunSfx.js'
import { LOCAL_KEYS } from '../engine/input.js'
import { EV_FLIP } from '@gr-sim/index.mjs'
import {
    LOCAL, CHARACTERS, COLORS, characterById, resolveColor, newSeed,
    loadLocalSettings, saveLocalSettings, loadLocalPicks, saveLocalPicks,
} from '../data/constants.js'

const route = useRoute()
const router = useRouter()
const { playSfx, startSfx, stopSfx, unlockAudio, isSfxMuted, toggleSfxMute } = useRunSfx()

const settings = reactive(loadLocalSettings())
watch(settings, s => saveLocalSettings({ ...s }), { deep: true })

const clampCount = n => Math.min(LOCAL.maxPlayers, Math.max(LOCAL.minPlayers, Math.floor(+n) || LOCAL.minPlayers))
const count = ref(clampCount(route.query.n))

// phase：setup | pick | countdown | running | paused | round | match
const phase = ref('setup')
const portrait = ref(false)
const countdownNum = ref(3)
const round = ref(1)
const scores = ref([])
const lastDistance = ref([])
const roundResult = ref({ winner: -1, draw: false, ranking: [] })
const matchWinner = ref(-1)
const debug = 'debug' in route.query

// ── 角色選擇：每個座位 { character, color, ready }，顏色不可重複 ──
const picks = ref([])
function initPicks() {
    const saved = loadLocalPicks()
    const used = new Set()
    picks.value = Array.from({ length: count.value }, (_, i) => {
        const s = saved[i] ?? {}
        const ch = characterById(s.character ?? CHARACTERS[i % CHARACTERS.length].id)
        let color = COLORS.find(c => c.id === (s.color ?? ch.color))?.id ?? ch.color
        if (used.has(color)) color = COLORS.find(c => !used.has(c.id)).id
        used.add(color)
        return { character: ch.id, color, ready: false }
    })
}
initPicks()

// 改了角色或顏色就取消準備
function setPick(i, v) {
    picks.value[i] = { ...picks.value[i], character: v.character, color: v.color, ready: false }
    saveLocalPicks(picks.value)
}

function takenFor(index) {
    const out = {}
    picks.value.forEach((p, i) => { if (i !== index) out[p.color] = `P${i + 1}` })
    return out
}

const colorHex = Object.fromEntries(COLORS.map(c => [c.id, resolveColor(c.id)]))
const zonePlayers = computed(() => picks.value.map((p, i) => {
    const ch = characterById(p.character)
    return { label: `P${i + 1}`, shape: ch.shape, color: colorHex[p.color], trail: ch.trail }
}))
const boardPlayers = computed(() => zonePlayers.value.map((p, i) => ({ ...p, score: scores.value[i] ?? 0, lastDistance: lastDistance.value[i] ?? 0 })))

function setCount(n) {
    count.value = n
    router.replace({ query: { ...route.query, n } })
    initPicks()
}

// ── 統計（頒獎用） ──
let stats = []
const resetStats = () => { stats = Array.from({ length: count.value }, () => ({ flips: 0, best: 0, blocked: 0 })) }

const awards = computed(() => {
    if (phase.value !== 'match') return []
    const ids = idx => idx.map(String)
    const top = (key) => {
        const m = Math.max(...stats.map(s => s[key]))
        return { m, who: stats.map((s, i) => (s[key] === m ? i : -1)).filter(i => i >= 0) }
    }
    const list = [{ id: 'champ', icon: '🏆', title: '冠軍', desc: `最先拿到 ${settings.targetScore} 分`, playerIds: ids([matchWinner.value]) }]
    const far = top('best')
    if (far.m > 0) list.push({ id: 'far', icon: '🚀', title: '跑最遠', desc: `單回合跑了 ${far.m} m`, playerIds: ids(far.who) })
    const fl = top('flips')
    if (fl.m > 0) list.push({ id: 'flips', icon: '🔄', title: '翻轉狂人', desc: `整場翻了 ${fl.m} 次`, playerIds: ids(fl.who) })
    const bl = top('blocked')
    if (bl.m > 30) list.push({ id: 'wall', icon: '🧱', title: '最愛撞牆', desc: `整場卡牆 ${(bl.m / 60).toFixed(1)} 秒`, playerIds: ids(bl.who) })
    return list
})

// ── 主迴圈 ──
let renderer = null
const loop = useRunLoop({
    render(frame) {
        renderer?.draw({ ...frame, mode: 'local', players: zonePlayers.value })
    },
    onStep(events, sim) {
        events.forEach((ev, i) => {
            if (!ev) return
            if (ev & EV_FLIP) playSfx('flip', { up: sim.state.chars[i].g < 0, player: i })
        })
    },
    // 死亡當下播音效、爆碎片（倒回重算不會越過死亡，所以不會「炸掉又復活」）
    onDeath(i) {
        playSfx('die')
        renderer?.burst(i)
    },
    onOver: endRound,
})

const debugText = computed(() => {
    if (!debug) return ''
    void loop.tick.value
    const s = loop.stats
    return `tick ${loop.tick.value} · 輸入 ${s.inputs} · 晚到 ${s.lateInputs}（最多 ${s.maxLateTicks}）· 倒回 ${s.rollbacks} · 丟棄 ${s.droppedTicks} tick`
})

const timers = new Set()
function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); fn() }, ms)
    timers.add(id)
}
function clearTimers() {
    timers.forEach(clearTimeout)
    timers.clear()
}

function newRound() {
    renderer?.reset()
    loop.newRun({ seed: newSeed(), players: count.value, mode: 'local' })
}

function countdown(ms) {
    phase.value = 'countdown'
    newRound()
    const steps = Math.max(1, Math.round(ms / 1000))
    countdownNum.value = steps
    playSfx('tick')
    for (let k = 1; k <= steps; k++) {
        later(() => {
            countdownNum.value = steps - k
            if (k < steps) playSfx('tick')
            else {
                playSfx('go')
                phase.value = 'running'
                loop.start()
            }
        }, k * 1000)
    }
}

function endRound(sim) {
    const res = sim.result()
    lastDistance.value = res.distances
    sim.state.chars.forEach((c, i) => {
        stats[i].flips += c.flips
        stats[i].blocked += c.blockedTicks
        stats[i].best = Math.max(stats[i].best, res.distances[i])
    })
    roundResult.value = { winner: res.winner, draw: res.draw, ranking: res.ranking }
    if (!res.draw && res.winner >= 0) scores.value[res.winner] = (scores.value[res.winner] ?? 0) + 1
    // 讓最後一個出局的碎片飛一下再跳結算
    later(showRoundResult, 600)
}

function showRoundResult() {
    loop.stop()
    const champ = scores.value.findIndex(s => s >= settings.targetScore)
    if (champ >= 0) {
        matchWinner.value = champ
        phase.value = 'match'
        playSfx('win')
        return
    }
    phase.value = 'round'
    playSfx(roundResult.value.draw ? 'lose' : 'round')
    later(nextRound, LOCAL.roundResultMs)
}

function nextRound() {
    round.value++
    countdown(LOCAL.roundCountdownMs)
}

function startMatch() {
    clearTimers()
    scores.value = Array(count.value).fill(0)
    lastDistance.value = Array(count.value).fill(0)
    roundResult.value = { winner: -1, draw: false, ranking: [] }
    matchWinner.value = -1
    round.value = 1
    resetStats()
    countdown(LOCAL.countdownMs)
}

function toggleReady(i) {
    unlockAudio()
    picks.value[i] = { ...picks.value[i], ready: !picks.value[i].ready }
    playSfx('click')
    if (picks.value.every(p => p.ready)) later(() => { if (phase.value === 'pick' && picks.value.every(p => p.ready)) startMatch() }, 400)
}

function onFlip(i, ts) {
    if (phase.value === 'running') loop.queueFlip(i, ts)
}

// 暫停：跑步中、倒數中、回合結算中都可以暫停（Esc、暫停鍵、切到背景、轉直向）。
// 進行中的計時器全部清掉，記下「繼續時要做什麼」，所以暫停不會被倒數或結算計時器蓋掉。
let resumeAction = null
function pause() {
    const p = phase.value
    if (p !== 'running' && p !== 'countdown' && p !== 'round') return
    clearTimers()
    loop.pause()
    if (p === 'running' && !loop.sim.value?.isOver()) resumeAction = () => { phase.value = 'running'; loop.start() }
    else if (p === 'running') resumeAction = showRoundResult // 回合剛結束、結算還沒跳出來
    else if (p === 'countdown') resumeAction = () => countdown(LOCAL.roundCountdownMs) // 重新倒數（還沒開跑，換新關卡無妨）
    else resumeAction = () => { phase.value = 'round'; later(nextRound, LOCAL.roundResultMs) }
    phase.value = 'paused'
}
function resume() {
    if (phase.value !== 'paused') return
    const go = resumeAction
    resumeAction = null
    go?.()
}

// 進入橫向全螢幕（支援的瀏覽器）；不支援就算了
function tryFullscreen() {
    if (!window.matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return
    document.documentElement.requestFullscreen?.()
        .then(() => screen.orientation?.lock?.('landscape'))
        .catch(() => {})
}

function goPick() {
    unlockAudio()
    tryFullscreen()
    toPick()
}
function toPick() {
    clearTimers()
    loop.stop()
    picks.value = picks.value.map(p => ({ ...p, ready: false }))
    phase.value = 'pick'
}
function toSetup() {
    resumeAction = null
    clearTimers()
    loop.stop()
    phase.value = 'setup'
}
function rematch() {
    startMatch()
}
function exitMatch() {
    toSetup()
}
function exitToLobby() {
    clearTimers()
    loop.stop()
    router.push({ name: 'gravity-run' })
}

function onReady(r) {
    renderer = r
    newRound()
}
function onResize() {
    if (phase.value !== 'running') loop.drawOnce()
}

function onVisibility() {
    if (document.hidden) pause()
}
let mq = null
function onOrientation() {
    portrait.value = !!mq?.matches
    if (portrait.value) pause()
}
function onKey(e) {
    if (e.code !== 'Escape') return
    if (phase.value === 'paused') resume()
    else pause()
}

onMounted(() => {
    startSfx()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('keydown', onKey)
    // 和單人一樣只對觸控裝置要求橫向；電腦上直的視窗（例如 DevTools 開在側邊）照樣能玩
    mq = window.matchMedia('(orientation: portrait) and (pointer: coarse)')
    mq.addEventListener('change', onOrientation)
    onOrientation()
})
onUnmounted(() => {
    stopSfx()
    clearTimers()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('keydown', onKey)
    mq?.removeEventListener('change', onOrientation)
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
})

</script>
