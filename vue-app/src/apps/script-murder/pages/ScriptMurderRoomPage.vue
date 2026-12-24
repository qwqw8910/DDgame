<template>
    <div class="sm-room relative flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas font-text text-ink pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />

        <RoomHeader title="劇本殺" :room-id="roomState.roomId" :progress="desktopGame ? '' : headerProgress" :wide="desktopGame || desktopReveal"
            @leave="goHome" @invite="handleCopyLink">
            <!-- 電腦版：目前階段與提示放在左上角（手機版是內容區最上面那張卡） -->
            <template v-if="desktopGame" #info>
                <SmStageBar layout="info" :view="view" :now="now" :is-host="roomState.isHost" :my-id="myId" />
            </template>
            <template #actions="{ btnClass }">
                <SmSoundPanel :btn-class="btnClass" />
                <button v-if="phase !== 'lobby' && isPlayer" type="button" :class="[btnClass, showNotes && 'bg-fill text-ink']"
                    :aria-pressed="showNotes" aria-label="我的推理" title="我的推理" @click="showNotes = !showNotes">
                    <RoomIcon name="pencil" />
                </button>
                <button v-if="phase !== 'lobby' && view?.script?.prologue?.length" type="button" :class="btnClass"
                    aria-label="重看序章" title="重看序章" @click="showPrologue = true">
                    <RoomIcon name="scroll" />
                </button>
                <button v-if="view" type="button" :class="btnClass" aria-label="規則說明" title="規則說明" @click="showGuide = true">
                    <RoomIcon name="book" />
                </button>
            </template>
            <template #players="{ btnClass }">
                <RoomPlayerPanel :players="roomState.players" :my-id="roomState.myPlayerId"
                    :host-id="roomState.room?.host_player_id" :is-host="roomState.isHost" :trigger-class="btnClass"
                    @kick="id => kickPlayer(id)" @transfer-host="id => transferHost(id)" />
            </template>
        </RoomHeader>

        <!-- 規則與共同背景 -->
        <SmGuideModal v-model="showGuide" :script="view?.script" />

        <!-- 我的推理：推理板＋筆記（電腦浮動視窗、手機底部面板，只存在自己的瀏覽器） -->
        <SmNotes v-if="phase !== 'lobby' && isPlayer" v-model="showNotes" :view="view" :my-id="myId" :sheet="!isDesktop" :storage-key="`sm-notes:${roomState.roomId}:${view?.gameNo ?? 0}`" />

        <!-- 讀手冊前的故事前導（共同背景導讀） -->
        <SmPrologue v-model="showPrologue" :script="view?.script" :role-id="view?.me?.roleId ?? ''" @done="markPrologueSeen" />

        <!-- 換幕過場 -->
        <SmActCurtain :view="view" />

        <!-- 載入中 -->
        <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
            <span class="spinner mb-3.5"></span>
            <p class="text-body text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出 / 無法加入 -->
        <RoomBlocked v-else-if="state.kicked || (state.error && !roomState.room && !nicknameTaken)" :kicked="!!state.kicked"
            :message="state.kicked || state.error" @back="goLobby" />

        <!-- 暱稱遮罩 -->
        <RoomNicknameGate v-else-if="showNicknameOverlay || nicknameTaken" :server-error="nicknameTaken ? state.error : ''"
            title="劇本殺" :room-id="(route.query.id || '').toUpperCase()" @submit="joinWithNickname" />

        <main v-else-if="roomState.room && view" :class="['relative z-10 mx-auto flex min-h-0 w-full flex-1 flex-col gap-3 p-3',
            desktopGame ? 'overflow-hidden lg:px-4' : desktopReveal ? 'max-w-6xl overflow-y-auto lg:px-4' : 'max-w-3xl overflow-y-auto']">
            <RoomSpectatorBar v-if="!isPlayer && phase !== 'lobby'"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin" @join="upgradeFromSpectator" />

            <!-- ═════════ 大廳 ═════════ -->
            <RoomLobby v-if="phase === 'lobby'" class="flex-1" :room-id="roomState.roomId" :players="roomState.players"
                :my-id="myId" :host-id="view.hostId" :is-host="roomState.isHost"
                :min-players="minHumans" :max-players="Math.max(1, seatsNeeded - botTotal)" :start-blocker="startBlocker"
                :players-count="playersCount"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin"
                settings-title="選擇劇本" :settings-note="roomState.isHost ? '點選卡片換劇本' : '由房主選擇'"
                @invite="handleCopyLink" @start="start" @join="upgradeFromSpectator">
                <template #after-players>
                    <div v-if="view.lobbyBots?.length || (view.devBots && roomState.isHost)"
                        class="rounded-tile border border-dashed border-hairline p-4">
                        <div v-if="view.lobbyBots?.length" class="mb-3 flex flex-wrap gap-2">
                            <span v-for="b in view.lobbyBots" :key="b.id"
                                class="inline-flex items-center gap-1.5 rounded-inset bg-fill px-3 py-2 text-base text-ink">
                                <span class="rounded-full bg-raised px-1.5 text-xs text-ink-muted">電腦</span>{{ b.name }}
                            </span>
                        </div>
                        <template v-if="view.devBots && roomState.isHost">
                            <button type="button" :class="primaryBtn + ' w-full'" @click="soloStart">
                                單人試玩（電腦補滿，立刻開始）
                            </button>
                            <div class="mt-2 flex flex-wrap items-center gap-2">
                                <span class="text-base text-ink-muted">測試用電腦：</span>
                                <button type="button" :class="ghostBtn" :disabled="openSeats <= 0" @click="setBots(botTotal + 1)">+1 位</button>
                                <button type="button" :class="ghostBtn" :disabled="openSeats <= 0" @click="setBots('fill')">補滿</button>
                                <button type="button" :class="ghostBtn" :disabled="!botTotal" @click="setBots(0)">移除</button>
                            </div>
                            <p class="m-0 mt-2 text-sm leading-relaxed text-ink-faint">
                                電腦會自動搜證、自動投票，但不會說出必說。僅限測試環境，正式環境不會出現。
                            </p>
                        </template>
                    </div>
                </template>
                <template #settings>
                    <SmScriptPicker :catalog="view.catalog" :selected-id="view.scriptId" :is-host="roomState.isHost"
                        @select="selectScript" />
                </template>
            </RoomLobby>

            <!-- ═════════ 真相 ═════════ -->
            <SmReveal v-else-if="phase === 'reveal'" :key="view.gameNo" :view="view" :is-host="roomState.isHost" :my-id="myId"
                :live="revealLive" :storage-key="`sm-reveal:${roomState.roomId}:${view.gameNo}`" @restart="restart" />

            <!-- ═════════ 遊戲中 ═════════ -->
            <template v-else>
                <!-- 手機：上方進度卡片＋底部固定操作列；電腦：按鈕浮在畫面下方正中央 -->
                <SmStageBar :layout="desktopGame ? 'actions' : 'tile'" :view="view" :now="now" :is-host="roomState.isHost" :my-id="myId"
                    @ready="setReady" @next="next" @brief-next="briefNext" @extend="extend" />
                <SmStageBar v-if="!desktopGame" layout="dock" :view="view" :now="now" :is-host="roomState.isHost" :my-id="myId"
                    @ready="setReady" @next="next" @brief-next="briefNext" @extend="extend" @abort="confirmAbort" />

                <!-- 電腦版（≥1024px）：滿版三欄，左 劇情、中 搜證／線索、右 手冊；每欄各自捲動、位置固定（同甜點守衛戰） -->
                <div v-if="desktopGame" class="grid min-h-0 flex-1 grid-cols-[minmax(300px,1fr)_minmax(380px,1.25fr)_minmax(320px,1fr)] gap-3">
                    <section class="flex min-h-0 flex-col" aria-labelledby="sm-col-story">
                        <h2 id="sm-col-story" :class="colTitle">流程</h2>
                        <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1 pb-24">
                            <SmStory :view="view" :my-id="myId" :show-must-say="false" :show-poll="false" @poll="poll" />
                            <div v-if="roomState.isHost" class="flex justify-center pt-2">
                                <button type="button" :class="secondaryBtn" @click="confirmAbort">中止這一局</button>
                            </div>
                        </div>
                    </section>

                    <TabsRoot v-model="midTab" class="flex min-h-0 flex-col" aria-label="搜證與線索">
                        <h2 :class="colTitle">現場</h2>
                        <!-- 要操作的投票放在中間欄最上面 -->
                        <div v-if="phase === 'vote' || (phase === 'act' && view.step === 'poll')" class="mb-3 max-h-[60%] shrink-0 overflow-y-auto">
                            <SmVote v-if="phase === 'vote'" :view="view" mode="vote" @choose="vote" />
                            <SmVote v-else :view="view" mode="poll" @choose="poll" />
                        </div>
                        <TabsList class="mb-2 grid shrink-0 grid-cols-2 gap-1 rounded-full bg-raised p-1 shadow-(--shadow-tile)" aria-label="搜證與線索">
                            <TabsTrigger v-for="t in MID_TABS" :key="t.id" :value="t.id" :class="tabTrigger">
                                {{ t.label }}
                                <span v-if="badges[t.id] && t.id !== midTab" :class="badgeClass(badges[t.id])">
                                    <template v-if="badges[t.id].kind === 'count'">{{ badges[t.id].count }}</template>
                                    <span class="sr-only">（{{ badges[t.id].label }}）</span>
                                </span>
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent value="search" class="min-h-0 flex-1 overflow-y-auto pr-1 pb-24">
                            <SmSearch :view="view" :my-id="myId" @search="search" @deep="deep" />
                        </TabsContent>
                        <TabsContent value="clues" class="min-h-0 flex-1 overflow-y-auto pr-1 pb-24">
                            <SmClues :view="view" :my-id="myId" @deep="deep" />
                        </TabsContent>
                    </TabsRoot>

                    <section class="flex min-h-0 flex-col" aria-labelledby="sm-col-book">
                        <h2 id="sm-col-book" :class="colTitle">手冊</h2>
                        <div class="min-h-0 flex-1 overflow-y-auto pr-1 pb-24">
                            <SmBook :view="view" :my-id="myId" />
                        </div>
                    </section>
                </div>

                <!-- 手機／平板：四個分頁 -->
                <template v-else>
                <SmVote v-if="phase === 'vote'" :view="view" mode="vote" @choose="vote" />

                <TabsRoot v-model="tab" class="flex flex-col gap-3 pb-20">
                    <TabsList class="sticky top-0 z-10 grid grid-cols-4 gap-1 rounded-full bg-raised p-1 shadow-(--shadow-tile)" aria-label="遊戲內容">
                        <TabsTrigger v-for="t in TABS" :key="t.id" :value="t.id" :class="tabTrigger">
                            {{ t.label }}
                            <span v-if="badges[t.id] && t.id !== tab" :class="badgeClass(badges[t.id])">
                                <template v-if="badges[t.id].kind === 'count'">{{ badges[t.id].count }}</template>
                                <span class="sr-only">（{{ badges[t.id].label }}）</span>
                            </span>
                        </TabsTrigger>
                    </TabsList>
                    <TabsContent value="story"><SmStory :view="view" :my-id="myId" @poll="poll" /></TabsContent>
                    <TabsContent value="book"><SmBook :view="view" :my-id="myId" /></TabsContent>
                    <TabsContent value="search"><SmSearch sheet :view="view" :my-id="myId" @search="search" @deep="deep" /></TabsContent>
                    <TabsContent value="clues"><SmClues :view="view" :my-id="myId" @deep="deep" /></TabsContent>
                </TabsRoot>

                </template>
            </template>
        </main>

        <Transition name="toast">
            <div v-if="toast.show" :class="['toast', 'show', toast.type]">{{ toast.msg }}</div>
        </Transition>
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, provide } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TabsRoot, TabsList, TabsTrigger, TabsContent } from 'reka-ui'
import { useScriptMurder } from '../composables/useScriptMurder.js'
import { getSavedNickname, saveNickname } from '@/shared/data/identity.js'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import RoomHeader from '@/shared/components/room/RoomHeader.vue'
import RoomLobby from '@/shared/components/room/RoomLobby.vue'
import RoomNicknameGate from '@/shared/components/room/RoomNicknameGate.vue'
import RoomBlocked from '@/shared/components/room/RoomBlocked.vue'
import RoomSpectatorBar from '@/shared/components/room/RoomSpectatorBar.vue'
import SmScriptPicker from '../components/SmScriptPicker.vue'
import SmStageBar from '../components/SmStageBar.vue'
import SmStory from '../components/SmStory.vue'
import SmBook from '../components/SmBook.vue'
import SmSearch from '../components/SmSearch.vue'
import SmClues from '../components/SmClues.vue'
import SmVote from '../components/SmVote.vue'
import SmReveal from '../components/SmReveal.vue'
import SmGuideModal from '../components/SmGuideModal.vue'
import SmPrologue from '../components/SmPrologue.vue'
import SmNotes from '../components/SmNotes.vue'
import SmActCurtain from '../components/SmActCurtain.vue'
import SmSoundPanel from '../components/SmSoundPanel.vue'
import { useSmSound } from '../composables/useSmSound.js'
import { useSmTheme } from '../composables/useSmTheme.js'
import { useSmTabBadges } from '../composables/useSmTabBadges.js'
import { useSmBoard, SM_BOARD } from '../composables/useSmBoard.js'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import { STEP_LABELS, SM_SCRIPT } from '../data/constants.js'
import { SM_NAMES, SM_CAST, buildNameIndex, buildCast } from '../data/roleColors.js'
import { primaryBtn, secondaryBtn, ghostBtn } from '../data/ui.js'

const route = useRoute()
const router = useRouter()

const {
    state, roomState, connect,
    selectScript, setBots, start, setReady, next, briefNext, extend, search, deep, poll, vote, restart,
    clearError, clearNotice, disconnect, copyInviteLink,
    kickPlayer, transferHost, leaveRoom, upgradeFromSpectator,
} = useScriptMurder()
useSmTheme()


const TABS = [
    { id: 'story', label: '劇情' },
    { id: 'book', label: '手冊' },
    { id: 'search', label: '搜證' },
    { id: 'clues', label: '線索' },
]
const tab = ref('story')

// 電腦版三欄：中欄只切搜證／線索；自動切分頁時跟著切
const MID_TABS = TABS.filter(t => t.id === 'search' || t.id === 'clues')
const midTab = ref('search')
watch(tab, (t) => { if (t === 'search' || t === 'clues') midTab.value = t })
const tabTrigger = 'relative min-h-10 cursor-pointer rounded-full border-0 bg-transparent text-base text-ink-muted transition-colors duration-150 data-[state=active]:bg-ink data-[state=active]:text-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
const colTitle = 'm-0 mb-2 shrink-0 px-1 font-text text-base font-semibold tracking-wider text-ink-muted'

const lgQuery = typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)') : null
const isDesktop = ref(!!lgQuery?.matches)
const onLgChange = (e) => { isDesktop.value = e.matches }
lgQuery?.addEventListener('change', onLgChange)
onUnmounted(() => lgQuery?.removeEventListener('change', onLgChange))

// ── Toast ─────────────────────────────────────────────────────────
const toast = ref({ show: false, msg: '', type: '' })
let _toastTimer = null
function showToast(msg, type = '', duration = 3000) {
    toast.value = { show: true, msg, type }
    clearTimeout(_toastTimer)
    _toastTimer = setTimeout(() => { toast.value.show = false }, duration)
}
watch(() => state.error, (m) => { if (m && roomState.room) { showToast(m, 'error'); clearError() } })
watch(() => state.notice, (m) => { if (m) { showToast(m, 'info'); clearNotice() } })

// ── 暱稱遮罩 ──────────────────────────────────────────────────────
const showNicknameOverlay = ref(false)
const nicknameTaken = computed(() => state.errorCode === 'NICKNAME_TAKEN' && !roomState.room)
function joinWithNickname(nickname) {
    clearError()
    saveNickname(nickname)
    showNicknameOverlay.value = false
    connect((route.query.id || '').toUpperCase(), nickname, false)
}

// ── 視圖衍生資料 ──────────────────────────────────────────────────
const view = computed(() => state.view)
// 角色名稱固定顏色：所有子元件的 SmText 共用同一份名稱索引（含別名）
provide(SM_NAMES, computed(() => buildNameIndex(view.value?.script)))
// 角色 → 扮演者暱稱：文字裡提到角色時補上誰演的
provide(SM_CAST, computed(() => buildCast(view.value, roomState.myPlayerId)))
// 線索卡要用的地點、幕次名稱
provide(SM_SCRIPT, computed(() => view.value?.script ?? null))
// 推理板：線索卡的「釘到推理板」和「我的推理」共用同一份；觀戰者沒有
const board = useSmBoard(computed(() => (view.value?.me ? `sm-board:${roomState.roomId}:${view.value.gameNo}:${roomState.myPlayerId}` : '')))
provide(SM_BOARD, computed(() => (view.value?.me ? board : null)))
const showGuide = ref(false)

// ── 故事前導：每局進入閱讀階段時跳一次；看過就記在 sessionStorage，重新整理不會再跳 ──
const showPrologue = ref(false)
const showNotes = ref(false)
const prologueKey = () => `sm-prologue:${roomState.roomId}:${view.value?.gameNo}`
function prologueSeen() {
    try { return sessionStorage.getItem(prologueKey()) === '1' } catch { return false }
}
function markPrologueSeen() {
    try { sessionStorage.setItem(prologueKey(), '1') } catch { /* 略過 */ }
}
const phase = computed(() => view.value?.phase ?? 'lobby')
const myId = computed(() => roomState.myPlayerId)
const isPlayer = computed(() => phase.value === 'lobby'
    ? roomState.players.some(p => p.id === myId.value)
    : !!view.value?.me)
const seatsNeeded = computed(() => view.value?.catalog?.find(s => s.id === view.value.scriptId)?.players ?? 5)
// 補電腦時只要 1 位真人就能開
// 大廳的電腦玩家佔座位：真人只要補滿剩下的座位
const botTotal = computed(() => view.value?.lobbyBots?.length ?? 0)
const minHumans = computed(() => Math.max(1, seatsNeeded.value - botTotal.value))
const openSeats = computed(() => seatsNeeded.value - botTotal.value - roomState.players.length)
const playersCount = computed(() => `${roomState.players.length}${botTotal.value ? ` + 電腦 ${botTotal.value}` : ''} / ${seatsNeeded.value}`)
function soloStart() {
    setBots('fill')
    start()
}
const startBlocker = computed(() => {
    const n = roomState.players.length
    if (n + botTotal.value > seatsNeeded.value) return `這本劇本是 ${seatsNeeded.value} 人本，多了 ${n + botTotal.value - seatsNeeded.value} 人，請移除電腦或有人改成觀戰`
    return ''
})
const desktopGame = computed(() => isDesktop.value && ['reading', 'act', 'vote'].includes(phase.value))
// 真相頁在電腦上加寬（開票四欄、時間線左右分、結算兩欄，見 SmReveal）
const desktopReveal = computed(() => isDesktop.value && phase.value === 'reveal')

// 分頁提醒：手機看得到目前分頁；電腦版劇情、手冊兩欄一直在畫面上，中欄看目前分頁
const visibleTabs = computed(() => (desktopGame.value ? ['story', 'book', midTab.value] : [tab.value]))
const badges = useSmTabBadges(view, visibleTabs, myId)
function badgeClass(b) {
    const base = 'pointer-events-none absolute rounded-full bg-brand'
    if (b.kind === 'count') return `${base} top-0.5 right-1 grid h-5 min-w-5 place-items-center px-1 text-xs font-semibold tabular-nums text-on-brand`
    if (b.kind === 'action') return `${base} top-1.5 right-2 size-2.5 ring-2 ring-raised motion-safe:animate-pulse`
    return `${base} top-1.5 right-2 size-2`
}

const headerProgress = computed(() => {
    const v = view.value
    if (!v || phase.value === 'lobby') return ''
    if (phase.value === 'act') return `${v.script.acts[v.actIndex]?.title.split('：')[0] ?? ''}・${STEP_LABELS[v.step] ?? ''}`
    if (phase.value === 'reading') return '閱讀手冊'
    if (phase.value === 'vote') return '最終指認'
    return '真相'
})

// 倒數用的時鐘
const now = ref(Date.now())
let _clock = null

// ── 自動切分頁 ──────────────────────────────────────────────────
// 只在換步驟時自動切分頁（重新整理、重連時也照目前步驟切）
let seenKey = null
let seenStep = null
watch(() => view.value && `${view.value.gameNo}|${view.value.phase}|${view.value.actIndex}|${view.value.step}|${view.value.brief?.idx ?? ''}`, (key) => {
    if (!key) { seenKey = null; seenStep = null; return }
    if (key === seenKey) return
    seenKey = key
    const v = view.value
    // 分頁只在換步驟時自動切；劇情與必說裡換下一項不切，免得打斷正在看手冊的人
    const stepKey = key.slice(0, key.lastIndexOf('|'))
    const stepChanged = stepKey !== seenStep
    seenStep = stepKey
    if (stepChanged) {
        showPrologue.value = v.phase === 'reading' && !!v.script?.prologue?.length && !prologueSeen()
        if (v.phase === 'reading') tab.value = 'book'
        else if (v.phase === 'act' && v.step === 'brief') tab.value = 'story'
        else if (v.phase === 'act' && v.step === 'search' && v.me) tab.value = 'search'
        else if ((v.phase === 'act' && v.step === 'poll') || v.phase === 'vote') tab.value = 'story'
    }
}, { immediate: true })

// ── 聲音 ──────────────────────────────────────────────────────────
// 環境音：遊戲進行中（讀手冊到投票）播辦公室低噪音；大廳、真相時停掉
// 時鐘滴答：討論剩最後 1 分鐘時每秒一聲；揭曉：進入真相時一聲重音（重新整理、中途加入不播）
const sound = useSmSound()
watch(phase, (p) => sound.setAmbient(['reading', 'act', 'vote'].includes(p) ? 'office' : null), { immediate: true })
let lastTick = null
watch(now, () => {
    const v = view.value
    if (!v || v.phase !== 'act' || v.step !== 'discuss' || !v.endsAt) { lastTick = null; return }
    const left = Math.ceil((v.endsAt - now.value) / 1000)
    if (left > 60 || left <= 0 || left === lastTick) return
    lastTick = left
    sound.play('tick', { tock: left % 2 === 1 })
})
// 真相：從投票直接進來才從開票開始播；重新整理、中途加入直接看結算
const revealLive = ref(false)
watch(phase, (p, before) => { revealLive.value = p === 'reveal' && ['vote', 'act', 'reading'].includes(before) })

// 輪到我發言：提示音＋手機震動（換到我的那一下才響，重新整理不響）
const myTurnKey = computed(() => {
    const b = view.value?.brief
    const it = b?.items?.[b.idx]
    return it?.kind === 'speak' && it.playerId === myId.value ? `${view.value.gameNo}|${view.value.actIndex}|${b.idx}` : ''
})
watch([myTurnKey, () => !!view.value], ([k], [, hadView]) => {
    if (!k || !hadView) return // 剛拿到第一份視圖（進房、重新整理）不算「換到我」
    sound.play('turn')
    try { navigator.vibrate?.([80, 60, 80]) } catch { /* 不支援就算了 */ }
})
onUnmounted(() => sound.stopAll())

function confirmAbort() {
    if (confirm('要中止這一局嗎？所有人會回到大廳。')) restart()
}

async function handleCopyLink() {
    if (await copyInviteLink()) showToast('邀請連結已複製', 'success')
    else showToast(`無法自動複製，請告訴朋友房號 ${roomState.roomId}`, 'error', 5000)
}

// ── 離開 ──────────────────────────────────────────────────────────
function goLobby() {
    disconnect()
    router.push({ name: 'script-murder' })
}
async function goHome() {
    if (['reading', 'act', 'vote'].includes(phase.value) && isPlayer.value
        && !confirm('遊戲進行中離開，你的角色會變成離線，其他人聽不到你的必說。確定要離開嗎？')) return
    await leaveRoom()
    goLobby()
}

// ── 初始化 ────────────────────────────────────────────────────────
onMounted(() => {
    _clock = setInterval(() => { now.value = Date.now() }, 1000)

    const roomId = (route.query.id || '').toUpperCase()
    const nickname = route.query.nickname?.trim() || getSavedNickname()
    const isCreating = route.query.create === '1'

    if (!roomId) { router.push({ name: 'script-murder' }); return }
    if (!nickname) {
        showNicknameOverlay.value = true
        return
    }
    if (isCreating) router.replace({ name: 'script-murder-room', query: { id: roomId, nickname } })
    connect(roomId, nickname, isCreating)
})

onUnmounted(() => {
    clearInterval(_clock)
    clearTimeout(_toastTimer)
    disconnect()
})
</script>
