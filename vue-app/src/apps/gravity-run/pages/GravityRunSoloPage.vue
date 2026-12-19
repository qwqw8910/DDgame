<template>
    <!-- 單人無盡（完全離線）：準備 → 跑 → 死亡結算 → 再跑一次；最高分存本機 -->
    <div class="fixed inset-0 touch-none overflow-hidden overscroll-none bg-canvas font-text text-ink select-none">
        <RunCanvas single-input @ready="onReady" @resize="onResize" @flip="onFlip" />
        <RunHud mode="solo" :distance="distance" :best="best" :show-pause="phase === 'running'" :debug="debugText" @pause="pause" />

        <!-- 準備 -->
        <div v-if="phase === 'ready'" class="pointer-events-none absolute inset-0 grid place-items-center">
            <div class="text-center">
                <p class="m-0 font-display text-[clamp(28px,6vw,44px)] text-ink">點一下開始</p>
                <p class="m-0 mt-2 text-base text-ink-muted">之後每點一下（或空白鍵）翻轉重力</p>
            </div>
        </div>

        <!-- 暫停 -->
        <div v-if="phase === 'paused'" class="absolute inset-0 grid place-items-center bg-canvas/70 p-4" data-no-flip>
            <section class="w-[min(90vw,22rem)] rounded-tile bg-raised p-5 shadow-(--shadow-tile)" aria-label="暫停">
                <h2 class="m-0 mb-4 font-display text-[28px] font-normal">暫停中</h2>
                <div class="flex flex-col gap-2">
                    <button type="button" class="gr-btn-primary" @click="resume">繼續</button>
                    <button type="button" class="gr-btn-ghost" @click="restart">重新開始</button>
                    <RouterLink :to="{ name: 'gravity-run' }" class="gr-btn-ghost">回入口</RouterLink>
                </div>
            </section>
        </div>

        <!-- 結算 -->
        <div v-if="phase === 'over' && showResult" class="absolute inset-0 grid place-items-center bg-canvas/70 p-4" data-no-flip>
            <section class="w-[min(90vw,22rem)] animate-pop-in rounded-tile bg-raised p-5 shadow-(--shadow-tile)" aria-label="本局結果" aria-live="polite">
                <p class="m-0 text-base font-medium text-brand-ink">{{ newRecord ? '新紀錄！' : DEATH_TEXT[deathCause] }}</p>
                <p class="m-0 mt-1 font-display text-[48px] leading-none tabular-nums">{{ distance }}<span class="ml-1 text-xl text-ink-muted">m</span></p>
                <p class="m-0 mt-2 text-base text-ink-muted">最高 {{ best }} m</p>
                <div class="mt-5 flex flex-col gap-2">
                    <button ref="retryBtn" type="button" class="gr-btn-primary" @click="restart">再跑一次</button>
                    <RouterLink :to="{ name: 'gravity-run' }" class="gr-btn-ghost">換角色 / 回入口</RouterLink>
                </div>
            </section>
        </div>

        <!-- 直向提示 -->
        <div v-if="portrait" class="absolute inset-0 grid place-items-center bg-canvas p-6 text-center" data-no-flip>
            <div>
                <svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" class="mx-auto size-16 text-ink-muted"><rect x="14" y="6" width="20" height="36" rx="3" /><path d="M40 20a14 14 0 0 1-6 14M34 34l1 -5M34 34l-5 0" stroke-linecap="round" /></svg>
                <p class="m-0 mt-4 font-display text-2xl">請把手機轉成橫向</p>
                <p class="m-0 mt-2 text-base text-ink-muted">橫向才看得到前方的障礙</p>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import RunCanvas from '../components/RunCanvas.vue'
import RunHud from '../components/RunHud.vue'
import { useRunLoop } from '../composables/useRunLoop.js'
import { useRunSfx } from '../composables/useRunSfx.js'
import { EV_FLIP, EV_LAND, DEATH_SPIKE, DEATH_FALL, DEATH_CAUGHT } from '@gr-sim/index.mjs'
import { loadCharacter, characterById, resolveColor, loadBest, saveBest, newSeed } from '../data/constants.js'

const DEATH_TEXT = { [DEATH_SPIKE]: '碰到尖刺了', [DEATH_FALL]: '掉出走廊了', [DEATH_CAUGHT]: '被紅線追上了', 0: '結束' }

const route = useRoute()
const { playSfx, haptic, startSfx, stopSfx, unlockAudio } = useRunSfx()

const pick = loadCharacter()
const ch = characterById(pick.character)
const players = [{ shape: ch.shape, color: resolveColor(pick.color), trail: ch.trail, label: '' }]

const phase = ref('ready') // ready | running | paused | over
const distance = ref(0)
const best = ref(loadBest())
const newRecord = ref(false)
const showResult = ref(false)
const deathCause = ref(0)
const retryBtn = ref(null)
const portrait = ref(false)
const debug = 'debug' in route.query

let renderer = null
let resultTimer = 0

const loop = useRunLoop({
    render(frame) {
        renderer?.draw({ ...frame, mode: 'endless', players })
        const d = frame.sim.distance(0)
        if (d !== distance.value) distance.value = d
    },
    onStep(events, sim) {
        const ev = events[0]
        if (!ev) return
        const c = sim.state.chars[0]
        if (ev & EV_FLIP) playSfx('flip', { up: c.g < 0 })
        if (ev & EV_LAND) playSfx('land')
    },
    onDeath() {
        playSfx('die')
        haptic(60)
        renderer?.burst(0)
    },
    onOver(sim) {
        phase.value = 'over'
        deathCause.value = sim.state.chars[0].death
        const d = sim.distance(0)
        distance.value = d
        newRecord.value = d > best.value
        if (newRecord.value) {
            best.value = d
            saveBest(d)
        }
        resultTimer = setTimeout(() => {
            showResult.value = true
            playSfx(newRecord.value ? 'record' : 'lose')
            nextTick(() => retryBtn.value?.focus())
        }, 700)
    },
})

const debugText = computed(() => {
    if (!debug) return ''
    void loop.tick.value
    const s = loop.stats
    return `tick ${loop.tick.value} · 輸入 ${s.inputs} · 晚到 ${s.lateInputs}（最多 ${s.maxLateTicks}）· 倒回 ${s.rollbacks} · 丟棄 ${s.droppedTicks} tick`
})

function newGame() {
    clearTimeout(resultTimer)
    renderer?.reset()
    loop.newRun({ seed: newSeed(), players: 1, mode: 'endless' })
    distance.value = 0
    showResult.value = false
    newRecord.value = false
    phase.value = 'ready'
}

function begin() {
    unlockAudio()
    phase.value = 'running'
    playSfx('go')
    loop.start()
}

function onFlip(ts) {
    if (portrait.value) return
    if (phase.value === 'ready') begin()
    else if (phase.value === 'running') loop.queueFlip(0, ts)
}

function pause() {
    if (phase.value !== 'running') return
    loop.pause()
    phase.value = 'paused'
}
function resume() {
    if (phase.value !== 'paused') return
    phase.value = 'running'
    loop.start()
}
function restart() {
    newGame()
}

function onReady(r) {
    renderer = r
    newGame()
}
function onResize() {
    if (phase.value !== 'running') loop.drawOnce()
}

// 切到背景、轉成直向：暫停
function onVisibility() {
    if (document.hidden) pause()
}
let mq = null
function onOrientation() {
    portrait.value = !!mq?.matches
    if (portrait.value) pause()
}
function onKey(e) {
    if (e.code === 'Escape') {
        if (phase.value === 'running') pause()
        else if (phase.value === 'paused') resume()
    } else if (e.code === 'Enter' && phase.value === 'over' && showResult.value && document.activeElement === document.body) {
        restart()
    }
}

onMounted(() => {
    startSfx()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('keydown', onKey)
    mq = window.matchMedia('(orientation: portrait) and (pointer: coarse)')
    mq.addEventListener('change', onOrientation)
    onOrientation()
})
onUnmounted(() => {
    stopSfx()
    clearTimeout(resultTimer)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('keydown', onKey)
    mq?.removeEventListener('change', onOrientation)
})

</script>
