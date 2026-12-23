<template>
    <div class="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas font-text text-ink pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />

        <RoomHeader title="劇本殺" :room-id="roomState.roomId" :progress="headerProgress"
            @leave="goHome" @invite="handleCopyLink">
            <template #actions="{ btnClass }">
                <SmVoiceButton :btn-class="btnClass" />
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

        <main v-else-if="roomState.room && view" class="relative z-10 mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-3 overflow-y-auto p-3">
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
                                🎮 單人試玩（電腦補滿，立刻開始）
                            </button>
                            <div class="mt-2 flex flex-wrap items-center gap-2">
                                <span class="text-base text-ink-muted">測試用電腦：</span>
                                <button type="button" :class="ghostBtn" :disabled="openSeats <= 0" @click="setBots(botTotal + 1)">+1 位</button>
                                <button type="button" :class="ghostBtn" :disabled="openSeats <= 0" @click="setBots('fill')">補滿</button>
                                <button type="button" :class="ghostBtn" :disabled="!botTotal" @click="setBots(0)">移除</button>
                            </div>
                            <p class="m-0 mt-2 text-sm leading-relaxed text-ink-faint">
                                電腦會自動搜證並公開找到的線索、自動投票，它們的必說由系統代為公開。僅限測試環境，正式環境不會出現。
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
            <SmReveal v-else-if="phase === 'reveal'" :view="view" :is-host="roomState.isHost"
                @replay="speakNarration" @restart="restart" />

            <!-- ═════════ 遊戲中 ═════════ -->
            <template v-else>
                <SmStageBar :view="view" :now="now" :is-host="roomState.isHost"
                    @ready="setReady" @next="next" @extend="extend" />

                <SmVote v-if="phase === 'vote'" :view="view" mode="vote" @choose="vote" />

                <TabsRoot v-model="tab" class="flex flex-col gap-3">
                    <TabsList class="sticky top-0 z-10 grid grid-cols-4 gap-1 rounded-full bg-raised p-1 shadow-(--shadow-tile)" aria-label="遊戲內容">
                        <TabsTrigger v-for="t in TABS" :key="t.id" :value="t.id"
                            class="relative min-h-10 cursor-pointer rounded-full border-0 bg-transparent text-base text-ink-muted transition-colors duration-150 data-[state=active]:bg-ink data-[state=active]:text-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                            {{ t.label }}
                            <span v-if="t.id === 'search' && searchOpen" class="absolute top-1.5 right-2 size-2 rounded-full bg-brand" aria-label="搜證中" />
                        </TabsTrigger>
                    </TabsList>
                    <TabsContent value="story"><SmStory :view="view" :my-id="myId" @replay="speakNarration" @poll="poll" /></TabsContent>
                    <TabsContent value="book"><SmBook :view="view" /></TabsContent>
                    <TabsContent value="search"><SmSearch :view="view" :my-id="myId" @search="search" @deep="deep" @reveal="revealClue" /></TabsContent>
                    <TabsContent value="clues"><SmClues :view="view" :my-id="myId" @deep="deep" @reveal="revealClue" /></TabsContent>
                </TabsRoot>

                <div v-if="roomState.isHost" class="flex justify-center pb-2">
                    <button type="button" :class="secondaryBtn" @click="confirmAbort">中止這一局</button>
                </div>
            </template>
        </main>

        <Transition name="toast">
            <div v-if="toast.show" :class="['toast', 'show', toast.type]">{{ toast.msg }}</div>
        </Transition>
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TabsRoot, TabsList, TabsTrigger, TabsContent } from 'reka-ui'
import { useScriptMurder } from '../composables/useScriptMurder.js'
import { useScriptVoice } from '../composables/useScriptVoice.js'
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
import SmVoiceButton from '../components/SmVoiceButton.vue'
import SmGuideModal from '../components/SmGuideModal.vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import { STEP_LABELS } from '../data/constants.js'
import { primaryBtn, secondaryBtn, ghostBtn } from '../data/ui.js'

const route = useRoute()
const router = useRouter()

const {
    state, roomState, connect,
    selectScript, setBots, start, setReady, next, extend, search, deep, revealClue, poll, vote, restart,
    clearError, clearNotice, disconnect, copyInviteLink,
    kickPlayer, transferHost, leaveRoom, upgradeFromSpectator,
} = useScriptMurder()

const { speak, stop: stopVoice } = useScriptVoice()

const TABS = [
    { id: 'story', label: '劇情' },
    { id: 'book', label: '手冊' },
    { id: 'search', label: '搜證' },
    { id: 'clues', label: '線索' },
]
const tab = ref('story')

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
const showGuide = ref(false)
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
const searchOpen = computed(() => phase.value === 'act' && view.value?.step === 'search')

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

// ── 語音主持＋自動切分頁 ──────────────────────────────────────────
function speakNarration() {
    const lines = view.value?.narration ?? []
    speak(lines.map((text, i) => ({ key: `n${i}`, text })), { force: true })
}

// 第一次收到狀態只記錄不出聲（重新整理、重連時不要突然開始念）
let seenKey = null
watch(() => view.value && `${view.value.gameNo}|${view.value.phase}|${view.value.actIndex}|${view.value.step}`, (key) => {
    if (!key) { seenKey = null; return }
    const first = seenKey === null
    if (key === seenKey) return
    seenKey = key
    const v = view.value
    if (v.phase === 'reading') tab.value = 'book'
    else if (v.phase === 'act' && v.step === 'brief') tab.value = 'story'
    else if (v.phase === 'act' && v.step === 'search' && v.me) tab.value = 'search'
    else if ((v.phase === 'act' && v.step === 'poll') || v.phase === 'vote') tab.value = 'story'
    if (first) return
    const shouldSpeak = (v.phase === 'act' && v.step === 'brief') || v.phase === 'vote' || v.phase === 'reveal'
    if (shouldSpeak) speak((v.narration ?? []).map((text, i) => ({ key: `n${i}`, text })))
    else if (v.phase === 'lobby') stopVoice()
}, { immediate: true })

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
        && !confirm('遊戲進行中離開，你的角色會變成離線，必說內容由系統代為公開。確定要離開嗎？')) return
    stopVoice()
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
    stopVoice()
    disconnect()
})
</script>
