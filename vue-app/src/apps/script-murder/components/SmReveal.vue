<template>
    <!--
      真相揭曉：分段演出，每個人在自己的手機上往下點
        開票 → 兇手 → 真相 → 時間線（平面圖重演） → 結算（身分、風向、記憶誤差）
      剛從投票進來（live）從開票開始播；重新整理、中途加入直接停在上次看到的段落（沒有紀錄就到結算）。
    -->
    <div ref="root" class="flex flex-col gap-3 pb-6">
        <!-- 段落切換 -->
        <!-- 黏在頂端：往上補一塊底色，捲動的內容不會從上方縫隙露出來 -->
        <nav class="sticky top-0 z-10 -mx-1 -mt-3 overflow-x-auto bg-canvas px-1 pt-3 pb-1" aria-label="真相段落">
            <ol class="m-0 flex list-none gap-1 rounded-full bg-raised p-1 shadow-(--shadow-tile)">
                <li v-for="(s, i) in STAGES" :key="s.id" class="flex-1">
                    <button type="button" :aria-current="i === stage ? 'step' : undefined"
                        :class="['min-h-10 w-full cursor-pointer whitespace-nowrap rounded-full border-0 px-3 text-base transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                            i === stage ? 'bg-ink text-canvas' : i < stage ? 'bg-transparent text-ink' : 'bg-transparent text-ink-faint']"
                        @click="goStage(i)">{{ s.label }}</button>
                </li>
            </ol>
        </nav>

        <!-- ═══ 開票 ═══ -->
        <section v-if="stageId === 'vote'" :class="tile" aria-live="polite" :aria-labelledby="ids.vote">
            <p class="m-0 text-base text-ink-muted">{{ v.script.title }}</p>
            <h2 :id="ids.vote" class="m-0 mt-1 font-display text-3xl font-normal text-ink">開票</h2>
            <ul class="m-0 mt-4 grid list-none grid-cols-1 gap-3 p-0 lg:grid-cols-4">
                <li v-for="r in suspects" :key="r.id"
                    :class="['flex flex-col rounded-inset p-3 lg:p-4 transition-[background-color,box-shadow] duration-500', counted && r.id === res.accused ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-fill']">
                    <div class="flex items-center justify-between gap-2 lg:flex-col lg:items-start">
                        <SmPortrait :role-id="r.id" :size="2.75" class="lg:hidden" />
                        <SmPortrait shape="card" :role-id="r.id" :size="5" class="max-lg:hidden" />
                        <span class="min-w-0 flex-1">
                            <span :class="[storyText, 'text-xl']"><SmText :text="r.name" /></span>
                            <span class="ml-2 text-sm text-ink-muted lg:ml-0 lg:block">{{ r.title }}</span>
                        </span>
                        <span class="shrink-0 font-text text-2xl font-medium tabular-nums text-ink lg:mt-3 lg:text-5xl">{{ shownTally[r.id] ?? 0 }}<span class="ml-0.5 text-sm text-ink-muted">票</span></span>
                    </div>
                    <span class="mt-2 block h-2 rounded-full bg-raised">
                        <span class="block h-full rounded-full bg-brand transition-[width] duration-500 ease-out" :style="{ width: `${barPct(r.id)}%` }" />
                    </span>
                    <!-- 誰投給他：一張一張落下 -->
                    <div class="mt-2 flex min-h-7 flex-wrap gap-1.5">
                        <span v-for="b in shownBallots.filter(x => x.roleId === r.id)" :key="b.playerId"
                            class="sm-ballot inline-flex items-center gap-1 rounded-full bg-raised px-2.5 py-0.5 text-sm text-ink">
                            <SmText :text="roleName(b.voterRoleId)" :nick="false" />
                            <span class="text-ink-muted">{{ nickOf(b.playerId) }}</span>
                            <b v-if="b.weight > 1" class="text-brand-ink">×{{ b.weight }}</b>
                        </span>
                    </div>
                </li>
            </ul>
            <p v-if="counted" class="sm-verdict m-0 mt-4 text-center text-lg text-ink">
                <template v-if="res.accused">被指認的是 <SmText :text="roleName(res.accused)" /></template>
                <template v-else-if="res.tie">最高票平手，沒有人被指認</template>
                <template v-else>沒有人投票</template>
            </p>
            <div class="mt-4 flex flex-wrap justify-end gap-2">
                <button v-if="!counted" type="button" :class="ghostBtn" @click="finishCount">直接看票數</button>
                <button v-else type="button" :class="primaryBtn" @click="goStage(stage + 1)">揭曉兇手</button>
            </div>
        </section>

        <!-- ═══ 兇手 ═══ -->
        <section v-else-if="stageId === 'killer'" :class="tile + ' overflow-hidden text-center lg:mx-auto lg:w-full lg:max-w-3xl lg:pb-10'" aria-live="polite" :aria-labelledby="ids.killer">
            <img v-if="res.truth.images?.killer" :src="assetUrl(v.script.id, res.truth.images.killer)" alt="" class="sm-finale-bg -mx-4 -mt-4 mb-1 block aspect-video w-[calc(100%+2rem)] max-w-none object-cover lg:aspect-[5/2]" />
            <p class="m-0 text-base text-ink-muted">真正的兇手是</p>
            <div class="sm-dossier mx-auto mt-4 max-w-xs" :style="{ '--who': killerColor }">
                <div class="sm-dossier-inner">
                    <SmPortrait shape="card" :role-id="res.killerRoleId" :size="8" />
                    <h2 :id="ids.killer" :class="[storyText, 'm-0 mt-3 text-4xl font-normal']"><SmText :text="killer?.name" /></h2>
                    <p class="m-0 mt-1 text-base text-ink-muted">{{ killer?.title }}</p>
                    <span class="sm-dossier-stamp">兇手</span>
                </div>
            </div>
            <p class="m-0 mt-6 font-display text-3xl text-ink">{{ headline }}</p>
            <p class="m-0 mt-2 text-base text-ink-muted"><SmText :text="detail" /></p>
            <p v-if="myOutcome" class="m-0 mt-3 text-xl font-medium" :class="myOutcome.win ? 'text-brand-ink' : 'text-ink'">{{ myOutcome.text }}</p>
            <div class="mt-6 flex justify-end">
                <button type="button" :class="primaryBtn" @click="goStage(stage + 1)">聽聽真相</button>
            </div>
        </section>

        <!-- ═══ 真相 ═══ -->
        <section v-else-if="stageId === 'truth'" :class="tile + ' overflow-hidden lg:mx-auto lg:w-full lg:max-w-3xl lg:p-8'" :aria-labelledby="ids.truth">
            <img v-if="res.truth.images?.truth" :src="assetUrl(v.script.id, res.truth.images.truth)" alt="" class="sm-finale-bg -mx-4 -mt-4 mb-2 block aspect-video w-[calc(100%+2rem)] max-w-none object-cover lg:-mx-8 lg:-mt-8 lg:w-[calc(100%+4rem)]" />
            <h2 :id="ids.truth" class="m-0 mb-4 font-display text-3xl font-normal text-ink">真相</h2>
            <p v-for="(line, i) in v.narration" :key="i" class="sm-truth-line"
                :class="[storyText, 'm-0 mb-4 text-lg last:mb-0']" :style="{ animationDelay: `${i * 700}ms` }"><SmText :text="line" /></p>
            <div class="mt-6 flex justify-end">
                <button type="button" :class="primaryBtn" @click="goStage(stage + 1)">重演案發經過</button>
            </div>
        </section>

        <!-- ═══ 時間線 ═══ -->
        <template v-else-if="stageId === 'timeline'">
            <SmRevealTimeline :timeline="res.truth.timeline" :script="v.script" />
            <div class="flex justify-end">
                <button type="button" :class="primaryBtn" @click="goStage(stage + 1)">看結算</button>
            </div>
        </template>

        <!-- ═══ 結算 ═══ -->
        <template v-else>
            <section :class="tile + ' text-center'">
                <p class="m-0 text-base text-ink-muted">{{ v.script.title }}</p>
                <h2 class="m-0 mt-1 font-display text-3xl font-normal text-ink">{{ headline }}</h2>
                <p class="m-0 mt-2 text-base text-ink-muted"><SmText :text="detail" /></p>
                <p v-if="myOutcome" class="m-0 mt-3 text-xl font-medium" :class="myOutcome.win ? 'text-brand-ink' : 'text-ink'">{{ myOutcome.text }}</p>
            </section>

            <div class="grid items-start gap-3 lg:grid-cols-2">
            <section :class="tile" :aria-labelledby="ids.cast">
                <h3 :id="ids.cast" :class="sectionTitle">身分公開</h3>
                <ul class="m-0 flex list-none flex-col gap-2 p-0">
                    <li v-for="s in v.seats" :key="s.playerId" class="flex items-center justify-between gap-3 rounded-inset bg-fill px-3 py-2">
                        <SmPortrait :role-id="s.roleId" :size="2.5" />
                        <span class="min-w-0 flex-1">
                            <span class="block text-base text-ink"><SmText :text="roleName(s.roleId)" /></span>
                            <span class="block text-sm text-ink-muted">
                                投給：<SmText :text="roleName(res.votes?.[s.playerId]) || '沒有投票'" :nick="false" />・取得 {{ cluesOf(s.playerId) }} 張線索
                            </span>
                        </span>
                        <span :class="['shrink-0 rounded-full px-2.5 py-0.5 text-sm font-medium',
                            res.factions[s.roleId] === 'killer' ? 'bg-brand text-on-brand' : 'bg-raised text-ink']">
                            {{ FACTION_TEXT[res.factions[s.roleId]] }}
                        </span>
                    </li>
                </ul>
            </section>

            <div class="flex flex-col gap-3">
                <SmSuspicionChart :view="v" />

                <section v-if="res.truth.notes.length" :class="tile" :aria-labelledby="ids.notes">
                    <h3 :id="ids.notes" :class="sectionTitle">記憶誤差的由來</h3>
                    <ul class="m-0 flex flex-col gap-1.5 pl-5">
                        <li v-for="(n, i) in res.truth.notes" :key="i" class="text-base leading-relaxed text-ink-muted"><SmText :text="n" /></li>
                    </ul>
                </section>
            </div>
            </div>
        </template>

        <div class="flex justify-center pt-2">
            <button v-if="isHost" type="button" :class="stageId === 'summary' ? primaryBtn : secondaryBtn" @click="emit('restart')">回大廳</button>
            <p v-else-if="stageId === 'summary'" class="m-0 text-base text-ink-muted">等房主回大廳…</p>
        </div>
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, useId } from 'vue'
import SmText from './SmText.vue'
import SmRevealTimeline from './SmRevealTimeline.vue'
import SmSuspicionChart from './SmSuspicionChart.vue'
import SmPortrait from './SmPortrait.vue'
import { FACTION_TEXT, assetUrl } from '../data/constants.js'
import { roleColorVar } from '../data/roleColors.js'
import { tile, sectionTitle, storyText, primaryBtn, secondaryBtn, ghostBtn } from '../data/ui.js'
import { useSmSound } from '../composables/useSmSound.js'

const props = defineProps({
    view: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
    myId: { type: String, default: '' },
    live: { type: Boolean, default: false },       // 剛從投票進來：從開票開始播
    storageKey: { type: String, default: '' },     // 記住看到哪一段（sessionStorage）
})
const emit = defineEmits(['restart'])
const { play } = useSmSound()

const root = ref(null)
const ids = { vote: useId(), killer: useId(), truth: useId(), cast: useId(), notes: useId() }
const STAGES = [
    { id: 'vote', label: '開票' },
    { id: 'killer', label: '兇手' },
    { id: 'truth', label: '真相' },
    { id: 'timeline', label: '時間線' },
    { id: 'summary', label: '結算' },
]

const v = computed(() => props.view)
const res = computed(() => v.value.reveal)
const roles = computed(() => Object.fromEntries(v.value.script.roles.map(r => [r.id, r])))
const roleName = id => roles.value[id]?.name ?? ''
const suspects = computed(() => v.value.script.roles.filter(r => r.suspect))
const killer = computed(() => roles.value[res.value.killerRoleId])
const killerColor = computed(() => roleColorVar(v.value.script, res.value.killerRoleId) ?? 'var(--color-brand)')
// 投票人：自己顯示「你」，電腦不顯示暱稱（角色名旁邊已經夠清楚）
const nickOf = (pid) => {
    if (pid === props.myId) return '你'
    return v.value.seats?.find(s => s.playerId === pid)?.bot ? '' : v.value.names?.[pid] ?? ''
}
const cluesOf = pid => (v.value.clues ?? []).filter(c => c.owner === pid).length

// ── 段落 ──────────────────────────────────────────────────────────
function savedStage() {
    if (!props.storageKey) return null
    try {
        const raw = sessionStorage.getItem(props.storageKey)
        return raw === null ? null : Number(raw)
    } catch { return null }
}
const stage = ref(savedStage() ?? (props.live ? 0 : STAGES.length - 1))
const stageId = computed(() => STAGES[stage.value]?.id ?? 'summary')
function goStage(i) {
    stage.value = Math.max(0, Math.min(STAGES.length - 1, i))
    // 房間頁捲動的是 <main>，不是 window
    root.value?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' })
}
const stingPlayed = ref(false)
watch(stage, (i) => {
    try { if (props.storageKey) sessionStorage.setItem(props.storageKey, String(i)) } catch { /* 略過 */ }
    // 第一次翻開兇手時一聲重音
    if (STAGES[i]?.id === 'killer' && !stingPlayed.value) { stingPlayed.value = true; play('sting') }
    if (STAGES[i]?.id === 'vote') startCount()
})

// ── 開票：一張一張開 ─────────────────────────────────────────────
const BALLOT_MS = 650
const ballots = computed(() => {
    const seatOrder = (v.value.seats ?? []).map(s => s.playerId)
    return Object.entries(res.value.votes ?? {})
        .map(([playerId, roleId]) => {
            const voterRoleId = v.value.seats?.find(s => s.playerId === playerId)?.roleId
            return { playerId, roleId, voterRoleId, weight: roles.value[voterRoleId]?.voteWeight ?? 1 }
        })
        .sort((a, b) => seatOrder.indexOf(a.playerId) - seatOrder.indexOf(b.playerId))
})
const opened = ref(0)
const shownBallots = computed(() => ballots.value.slice(0, opened.value))
const counted = computed(() => opened.value >= ballots.value.length)
const shownTally = computed(() => {
    const t = {}
    for (const b of shownBallots.value) t[b.roleId] = (t[b.roleId] ?? 0) + b.weight
    return t
})
const maxTally = computed(() => Math.max(1, ...Object.values(res.value.tally ?? {})))
const barPct = id => Math.round(((shownTally.value[id] ?? 0) / maxTally.value) * 100)

let countTimer = null
function startCount() {
    clearInterval(countTimer)
    opened.value = 0
    if (!ballots.value.length) return
    countTimer = setInterval(() => {
        opened.value++
        play('ballot')
        if (counted.value) clearInterval(countTimer)
    }, BALLOT_MS)
}
function finishCount() {
    clearInterval(countTimer)
    opened.value = ballots.value.length
}
onMounted(() => { if (stageId.value === 'vote') startCount() })
onUnmounted(() => clearInterval(countTimer))

// ── 勝負文字 ─────────────────────────────────────────────────────
const headline = computed(() => (res.value.winner === 'good' ? '好人獲勝' : '兇手獲勝'))
const detail = computed(() => {
    const k = killer.value?.name ?? ''
    if (res.value.winner === 'good') return `大家指認了 ${k}，他就是兇手。`
    if (res.value.tie) return `最高票平手，兇手 ${k} 逃過一劫。`
    if (!res.value.accused) return `沒有人被指認，兇手 ${k} 逃過一劫。`
    return `大家指認了 ${roleName(res.value.accused)}，但真正的兇手是 ${k}。`
})
const myOutcome = computed(() => {
    const me = v.value.me
    if (!me) return null
    const iAmKiller = res.value.killerRoleId === me.roleId
    const win = (res.value.winner === 'killer') === iAmKiller
    if (iAmKiller) return { win, text: win ? '原來就是你，而且你逃過了！' : '原來就是你……被大家抓到了。' }
    return { win, text: win ? '你贏了' : '你輸了' }
})
</script>

<style scoped>
/* 真相插畫：底部淡出，不和文字搶 */
.sm-finale-bg { mask-image: linear-gradient(black 55%, transparent); animation: sm-finale-in 1600ms ease-out; }
@keyframes sm-finale-in { from { opacity: 0; } }

/* 開票：票從上面落下 */
.sm-ballot { animation: sm-ballot-in 420ms cubic-bezier(0.3, 1.4, 0.5, 1) both; }
@keyframes sm-ballot-in {
    from { opacity: 0; transform: translateY(-14px) scale(0.9); }
    to { opacity: 1; transform: none; }
}
.sm-verdict { animation: sm-fade-up 600ms ease-out both; }

/* 兇手檔案卡：翻面登場、蓋上「兇手」章 */
.sm-dossier { perspective: 900px; }
.sm-dossier-inner {
    position: relative;
    padding: 1.75rem 1rem 1.5rem;
    border-radius: var(--radius-tile, 1rem);
    background:
        radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--who) 25%, transparent), transparent 70%),
        var(--color-fill);
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--who) 60%, transparent), 0 14px 40px rgb(0 0 0 / 0.45);
    animation: sm-dossier-flip 900ms cubic-bezier(0.2, 0.8, 0.2, 1) 200ms both;
}
.sm-dossier-stamp {
    position: absolute;
    top: 1rem;
    right: 0.9rem;
    padding: 0.1rem 0.6rem;
    border: 3px solid var(--color-brand);
    outline: 1px solid var(--color-brand);
    outline-offset: 2px;
    border-radius: 0.3rem;
    color: var(--color-brand);
    font-family: var(--font-display);
    font-size: 1.1rem;
    font-weight: 700;
    letter-spacing: 0.3em;
    transform: rotate(-12deg);
    animation: sm-dossier-stamp 450ms cubic-bezier(0.3, 1.6, 0.5, 1) 1100ms both;
}
@keyframes sm-dossier-flip {
    from { transform: rotateY(-180deg); opacity: 0; filter: brightness(2); }
    55% { opacity: 1; }
    to { transform: none; opacity: 1; filter: none; }
}
@keyframes sm-dossier-stamp {
    from { transform: rotate(-12deg) scale(2.6); opacity: 0; }
    to { transform: rotate(-12deg) scale(1); opacity: 0.9; }
}

/* 真相：一段一段浮現 */
.sm-truth-line { animation: sm-fade-up 900ms ease-out both; }
@keyframes sm-fade-up {
    from { opacity: 0; transform: translateY(8px); filter: blur(3px); }
    to { opacity: 1; transform: none; filter: none; }
}

@media (prefers-reduced-motion: reduce) {
    .sm-ballot, .sm-verdict, .sm-dossier-inner, .sm-dossier-stamp, .sm-truth-line, .sm-finale-bg { animation: none; }
}
</style>
