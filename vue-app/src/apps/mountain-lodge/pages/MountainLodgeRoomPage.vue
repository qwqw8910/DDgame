<template>
    <div class="lodge-bg flex h-[100dvh] w-full flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]" :style="{ '--lodge-pattern': `url(${PATTERN_BG_IMG})` }">
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />
        <!-- Header -->
        <header class="relative z-40 shrink-0 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2 border-b border-border bg-header backdrop-blur-md">
            <div class="flex items-center gap-1 min-w-0">
                <button class="header-back-btn" aria-label="離開房間" @click="goHome">
                    ←<span class="hidden sm:inline"> 離開</span>
                </button>
                <span class="font-bold text-heading truncate">山中別館 🏚️</span>
            </div>
            <div :class="['flex items-center gap-2 order-last w-full justify-center sm:order-none sm:w-auto', inGame ? 'max-sm:hidden' : '']">
                <span class="font-mono font-semibold tracking-[3px] text-neon-purple-light">{{ roomState.roomId }}</span>
                <span class="text-sm text-body">{{ roomState.players.length }}/{{ roomState.room?.max_players ?? '?' }} 人</span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
                <RoomPlayerPanel :players="roomState.players" :my-id="roomState.myPlayerId"
                    :host-id="roomState.room?.host_player_id" :is-host="roomState.isHost"
                    @kick="id => kickPlayer(id)" @transfer-host="id => transferHost(id)" />
                <LodgeSoundPanel />
                <button class="header-icon-btn" title="故事背景" aria-label="故事背景" @click="showStory = true">📜</button>
                <button class="header-icon-btn" title="角色介紹" aria-label="角色介紹" @click="showRoles = true">🎭</button>
                <button class="header-icon-btn" title="複製邀請連結" aria-label="複製邀請連結" @click="handleCopyLink">🔗</button>
            </div>
        </header>

        <!-- 故事背景（開場說明用） -->
        <GameGuideModal v-model="showStory" title="📜 故事背景" confirm-text="關閉">
            <div class="flex flex-col gap-3 leading-relaxed text-body">
                <p class="m-0">故事發生在一座偏僻的山中別館。</p>
                <p class="m-0">賓客受主人邀請來到別館，當晚主人被殺。警察無法立刻趕到，而最恐怖的是：<strong class="text-heading">殺人魔就在賓客之中</strong>。</p>
                <p class="m-0">在警察到達之前，大家決定先把最可疑的人關進地下的鍋爐室。問題是，沒有人知道誰才是殺人魔。</p>
                <p class="m-0">玩家只能依靠：</p>
                <p class="m-0 text-center font-semibold text-heading">目擊情報 + 玩家說詞 + 角色能力 + 推理</p>
                <p class="m-0">找出殺人魔躲在哪個地點。</p>
            </div>
        </GameGuideModal>

        <!-- 角色介紹：圖片 + 能力 -->
        <LodgeRoleGuide v-model="showRoles" :active-roles="view?.levelRoles ?? []" />

        <!-- 載入中 -->
        <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
            <div class="text-5xl mb-3">🏚️</div>
            <span class="spinner mb-3.5"></span>
            <p class="text-body text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出 / 無法加入 -->
        <div v-else-if="state.kicked || (state.error && !roomState.room)" class="overlay">
            <div class="overlay-card text-center">
                <div class="text-4xl mb-2">🚪</div>
                <p class="text-heading text-lg font-semibold mb-1">{{ state.kicked ? '你已離開房間' : '無法進入房間' }}</p>
                <p class="text-body mb-4">{{ state.kicked || state.error }}</p>
                <button class="btn-primary" @click="goLobby">回到入口</button>
            </div>
        </div>

        <!-- 暱稱遮罩 -->
        <div v-else-if="showNicknameOverlay" class="overlay">
            <div class="overlay-card">
                <div class="section-header mb-4">
                    <div class="section-icon">👤</div>
                    <h2 class="neon-heading text-xl">輸入你的暱稱</h2>
                    <p class="text-sm text-body m-0">讓朋友知道你是誰！</p>
                </div>
                <div class="input-wrapper mb-3">
                    <span class="input-icon">✏️</span>
                    <input v-model="overlayNickname" ref="overlayInputRef" class="game-input" type="text"
                        placeholder="你的暱稱…" maxlength="12" aria-label="暱稱" autocomplete="off"
                        @keydown.enter="joinWithNickname" />
                </div>
                <button class="btn-primary" @click="joinWithNickname">加入房間 🚀</button>
            </div>
        </div>

        <main v-else-if="roomState.room && view"
            :class="inGame
                ? 'flex min-h-0 w-full flex-1 flex-col gap-2 overflow-hidden p-2 sm:p-3'
                : 'mx-auto w-full min-h-0 flex-1 max-w-3xl lg:max-w-6xl overflow-y-auto overflow-x-hidden px-3 sm:px-4 py-4 flex flex-col gap-4'">

            <!-- 開票階段：有能力的人醒目提示 -->
            <div v-if="canActNow" class="shrink-0 animate-ability-glow rounded-xl border border-amber-300/70 bg-amber-400/15 px-3 py-1.5 text-center text-sm font-bold text-amber-200" role="alert">
                ⚡ 你是{{ ROLES[abilityRole].name }}！現在可以發動能力，剩 {{ Math.ceil(remaining) }} 秒（在操作區發動，也可以選擇不公開）
            </div>

            <!-- 觀戰提示 -->
            <div v-if="roomState.isSpectator" class="game-card shrink-0 flex flex-wrap items-center justify-between gap-2 py-3" role="status">
                <span class="text-label">👀 你正在觀戰（牌局進行中），看不到任何人的手牌。</span>
                <button v-if="roomState.spectatorCanJoin || phase === 'lobby'" class="btn-primary btn-full sm:w-auto"
                    @click="upgradeFromSpectator">加入下一局</button>
            </div>

            <!-- ═════════════ 大廳 ═════════════ -->
            <LodgeLobbyPanel v-if="phase === 'lobby'" :view="view" :room-state="roomState"
                :need-players="needPlayers" :player-limit="playerLimit"
                @copy-link="handleCopyLink" @settings="setSettings" @start="startGame" />

            <!-- ═════════════ 牌局進行中 / 結算 ═════════════ -->
            <template v-else>
                <!-- 狀態列 -->
                <LodgeStatusBar :view="view" :phase="phase" :phase-label="phaseLabel" :phase-hint="phaseHint"
                    :remaining="remaining" :is-my-turn="isMyTurn" :can-act-now="canActNow" :name-of="nameOf" />

                <!-- 4×2 場地盤面（左／上）+ 我的操作區（右／下）：整塊固定在視窗內，不捲動 -->
                <div class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,42%)] gap-2 side:grid-cols-[minmax(0,1fr)_clamp(300px,32vw,400px)] side:grid-rows-1">

                <!-- 場地盤面：第 1–6 格＝玩家地點，第 7 格客房，第 8 格鍋爐室（位置固定，不隨人數變動） -->
                <section aria-label="場地盤面" class="grid min-h-0 min-w-0 grid-cols-4 grid-rows-2 gap-[clamp(4px,1vw,12px)]">
                    <template v-for="(p, i) in boardSlots" :key="p?.id ?? `empty-${i}`">
                        <LodgeSeat v-if="p"
                            :location="locationOf(p.id)" :player="p" :is-me="p.id === myId"
                            :has-card="p.id === myId ? !!view.me?.card : view.keptIds.includes(p.id)"
                            :revealed-card="result?.cards[p.id] ?? null"
                            :is-actor="view.actorId === p.id"
                            :selectable="isSeatSelectable(p.id)"
                            :selected="isSeatSelected(p.id)"
                            :voted="phase === 'voting' && view.votedIds.includes(p.id)"
                            :vote-count="showVoteCounts ? result.voteCounts[p.id] : null"
                            :boiler="!!result && result.boilerIds.includes(p.id)"
                            :reveal-delay="revealDelayOf(i)"
                            @select="selectSeat(p.id)" />
                        <div v-else class="rounded-xl border border-dashed border-border/40" aria-hidden="true"></div>
                    </template>
                    <LodgeSeat :location="LODGE_ROOM" :has-card="view.lodgeRoomFilled"
                        :revealed-card="result?.lodgeRoomCard ?? null"
                        :selectable="isSeatSelectable(LODGE_ROOM_ID)" :selected="isSeatSelected(LODGE_ROOM_ID)"
                        :vote-count="showVoteCounts ? result.voteCounts[LODGE_ROOM_ID] : null"
                        :boiler="!!result && result.boilerIds.includes(LODGE_ROOM_ID)"
                        :reveal-delay="revealDelayOf(boardSlots.length)"
                        @select="selectSeat(LODGE_ROOM_ID)" />
                    <LodgeBoiler :cards="result ? result.boilerIds.map(cardOf) : []"
                        :empty="!!result && !result.boilerIds.length"
                        :aside-count="result ? 0 : view.asideCount"
                        :aside-cards="view.asideCards ?? view.me?.asideCards ?? null" />
                </section>

                <!-- 我的操作區：內容多時僅此區內部捲動 -->
                <div class="flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain pr-0.5">
                <!-- 結算橫幅 -->
                <LodgeResultBanner v-if="phase === 'result' && result" :result="result" :reason="resultReason"
                    :is-spectator="roomState.isSpectator" :i-won="iWon" />
                <PartyAwards v-if="phase === 'result' && result" :key="view.gameNo" :awards="result.awards" :name-of="nameOf"
                    title="山中別館・本局頒獎" :delay="2500" :hold="!!revealEvent" @card="play('myTurn')" />

                <!-- 我的區域 -->
                <LodgeMyArea v-if="view.me && !result"
                    v-model:keep-choice="keepChoice" v-model:ability-open="abilityOpen" v-model:accuse-choice="accuseChoice"
                    :view="view" :phase="phase" :my-id="myId" :remaining="remaining"
                    :is-my-turn="isMyTurn" :my-hand="myHand" :is-last-player="isLastPlayer"
                    :can-confirm-pass="canConfirmPass" :pass-locked="passLocked" :vote-choice="voteChoice"
                    :ability-role="abilityRole" :show-ability-panel="showAbilityPanel"
                    :lawyer-target="lawyerTarget" :detective-targets="detectiveTargets"
                    :name-of="nameOf" :location-of="locationOf" :target-name="targetName"
                    @confirm-pass="confirmPass" @confirm-vote="confirmVote"
                    @confirm-accuse="confirmAccuse" @confirm-butler="confirmButler"
                    @reveal-ability="revealAbility()" @show-aside="showAside" />

                <!-- 房主控制 -->
                <section v-if="roomState.isHost && hostControlsVisible" class="flex flex-wrap gap-2 justify-center">
                    <button v-if="phase === 'passing' && actorOffline" class="btn-secondary" @click="autoPlay">
                        代 {{ nameOf(view.actorId) }}（離線）隨機傳牌
                    </button>
                    <button v-if="phase === 'discussion'" class="btn-secondary" @click="endDiscussion">提前進入投票 ⏭️</button>
                    <button v-if="phase === 'voting'" class="btn-secondary" @click="forceResult">強制開票</button>
                    <button v-if="phase === 'reveal'" class="btn-secondary" @click="forceResult">直接結算 ⏭️</button>
                </section>

                <!-- 開票與結算：誰投了哪裡全部公開，能力公開即時顯示 -->
                <LodgeBallots v-if="showBallots" :view="view" :phase="phase" :ballots="ballots"
                    :voided-ids="voidedIds" :merchant-ids="merchantIds"
                    :name-of="nameOf" :location-of="locationOf" :reveal-text="revealText" />

                <!-- 傳牌紀錄：進行中只顯示自己的動作，完整紀錄於結算時由回放公開 -->
                <section v-if="myPassLog.length && phase !== 'result'" class="game-card py-3">
                    <h3 class="m-0 mb-2 text-sm font-semibold text-label">我的傳牌紀錄</h3>
                    <ol class="m-0 pl-5 text-sm text-body leading-relaxed">
                        <li v-for="l in myPassLog" :key="l.step">
                            {{ nameOf(l.from) }} → {{ l.to === 'lodge-room' ? '客房' : nameOf(l.to) }}
                        </li>
                    </ol>
                </section>

                    <!-- 結算：真相回放（全螢幕面板）與再來一局 -->
                    <section v-if="phase === 'result' && result" class="flex shrink-0 flex-col gap-2">
                        <button class="btn-primary btn-full" @click="showReplay = true">🔍 真相回放</button>
                        <button v-if="roomState.isHost" class="btn-secondary btn-full" @click="playAgain">再來一局 🔄</button>
                        <p v-else class="m-0 text-center text-sm text-body">等待房主開啟下一局…</p>
                    </section>
                </div>
                </div>

                <!-- 真相回放：全螢幕面板，面板內部捲動 -->
                <LodgeReplayModal v-if="phase === 'result' && result && showReplay" :result="result"
                    :players="roomState.players" :locations="view.locations"
                    :reveal-text="revealText" :card-names="cardNames" @close="showReplay = false" />
            </template>
        </main>

        <!-- 階段切換的眼皮轉場 -->
        <LodgeEyelids :play-key="blinkKey" />
        <LodgePhaseBanner :play-key="phaseBanner.key" :icon="phaseBanner.icon" :text="phaseBanner.text" :sub="phaseBanner.sub" />

        <!-- 能力公開彈窗（全員同步） -->
        <LodgeRevealModal :event="revealEvent" @close="nextReveal" />

        <!-- 備忘錄：開局到結算隨時可寫（只存在這個瀏覽器） -->
        <LodgeNotes v-if="phase !== 'lobby' && view?.me" v-model:open="showNotes" v-model:notes="notes" />

        <Transition name="toast">
            <div v-if="toast.show" :class="['toast', 'show', toast.type]">{{ toast.msg }}</div>
        </Transition>
    </div>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getSavedNickname, saveNickname } from '@/shared/data/identity.js'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import GameGuideModal from '@/shared/components/GameGuideModal.vue'
import { useMountainLodge } from '../composables/useMountainLodge.js'
import { useLodgeDarkTheme } from '../composables/useLodgeDarkTheme.js'
import { useLodgeView } from '../composables/useLodgeView.js'
import { useRevealQueue } from '../composables/useRevealQueue.js'
import { useLodgeCues } from '../composables/useLodgeCues.js'
import { useLodgeActions } from '../composables/useLodgeActions.js'
import { useLodgeNotes } from '../composables/useLodgeNotes.js'
import LodgeSoundPanel from '../components/LodgeSoundPanel.vue'
import LodgeEyelids from '../components/LodgeEyelids.vue'
import LodgeSeat from '../components/LodgeSeat.vue'
import LodgeBoiler from '../components/LodgeBoiler.vue'
import LodgeRoleGuide from '../components/LodgeRoleGuide.vue'
import LodgeRevealModal from '../components/LodgeRevealModal.vue'
import LodgePhaseBanner from '../components/LodgePhaseBanner.vue'
import LodgeLobbyPanel from '../components/LodgeLobbyPanel.vue'
import LodgeStatusBar from '../components/LodgeStatusBar.vue'
import LodgeResultBanner from '../components/LodgeResultBanner.vue'
import PartyAwards from '@/shared/components/PartyAwards.vue'
import { useSound } from '../composables/useSound.js'
import LodgeMyArea from '../components/LodgeMyArea.vue'
import LodgeBallots from '../components/LodgeBallots.vue'
import LodgeReplayModal from '../components/LodgeReplayModal.vue'
import LodgeNotes from '../components/LodgeNotes.vue'
import { PATTERN_BG_IMG, ROLES, LODGE_ROOM, LODGE_ROOM_ID } from '../data/constants.js'

const route = useRoute()
const router = useRouter()

const {
    state, roomState, connect, setSettings, startGame, keepCard, autoPlay, endDiscussion,
    vote, forceResult, playAgain, clearError, clearNotice, disconnect, copyInviteLink,
    kickPlayer, transferHost, leaveRoom, upgradeFromSpectator, revealAbility, showAside,
} = useMountainLodge()

// ── 主題（固定深色）──────────────────────────────────────────────
useLodgeDarkTheme()

// ── 故事背景 ──────────────────────────────────────────────────────
const showStory = ref(false)
const showRoles = ref(false)

// ── Toast ─────────────────────────────────────────────────────────
const toast = ref({ show: false, msg: '', type: '' })
let _toastTimer = null
function showToast(msg, type = '', duration = 3000) {
    toast.value = { show: true, msg, type }
    clearTimeout(_toastTimer)
    _toastTimer = setTimeout(() => { toast.value.show = false }, duration)
}

// ── 暱稱遮罩 ──────────────────────────────────────────────────────
const showNicknameOverlay = ref(false)
const overlayNickname = ref('')
const overlayInputRef = ref(null)

function joinWithNickname() {
    const nickname = overlayNickname.value.trim()
    if (!nickname) { showToast('請輸入暱稱！', 'error'); return }
    saveNickname(nickname)
    showNicknameOverlay.value = false
    connect((route.query.id || '').toUpperCase(), nickname, false)
}

// ── 視圖衍生資料與操作 ────────────────────────────────────────────
// 呼叫順序有相依性：後面的 composable 會用到前面宣告的 ref
const game = useLodgeView({ state, roomState })
const {
    view, phase, result, myId, needPlayers, playerLimit, nameOf, locationOf, cardOf,
    boardSlots, inGame, myPassLog, isMyTurn, myHand, isLastPlayer, actorOffline, hostControlsVisible,
    abilityRole, voidedIds, merchantIds, lawyerTarget, detectiveTargets, targetName,
    revealText, cardNames, showVoteCounts, showBallots, ballots, canActNow, iWon,
    phaseLabel, phaseHint, resultReason, remaining,
} = game

const showReplay = ref(false)
const { play } = useSound()
watch(phase, p => { if (p !== 'result') showReplay.value = false })

const { revealEvent, nextReveal } = useRevealQueue(game)
const { revealDelayOf, phaseBanner } = useLodgeCues({ ...game, roomState, revealEvent, showToast })

const {
    abilityOpen, showAbilityPanel, accuseChoice, confirmAccuse, confirmButler,
    keepChoice, passLocked, canConfirmPass, confirmPass,
    voteChoice, confirmVote, isSeatSelectable, isSeatSelected, selectSeat,
} = useLodgeActions({ ...game, keepCard, vote, revealAbility })

// ── 眼皮轉場：只在第一次進入牌局（開局）時播放 ──────────────────
const blinkKey = ref(0)
watch(phase, (p, old) => { if (old === 'lobby' && p === 'passing') blinkKey.value++ })

const { showNotes, notes } = useLodgeNotes({ view, roomState })

// ── 通知 / 錯誤 ───────────────────────────────────────────────────
watch(() => state.notice, (msg) => {
    if (msg) { showToast(msg, 'info', 4500); clearNotice() }
})
watch(() => state.error, (msg) => {
    if (msg && roomState.room) { showToast(msg, 'error'); clearError() }
})

function handleCopyLink() {
    copyInviteLink()
    showToast('邀請連結已複製 🔗', 'success')
}

// ── 離開 ──────────────────────────────────────────────────────────
function goLobby() {
    disconnect()
    router.push({ name: 'mountain-lodge' })
}
async function goHome() {
    const inGame = phase.value !== 'lobby' && !!view.value?.me
    const msg = inGame ? '離開房間會中止本局，確定要離開嗎？' : '確定要離開房間嗎？離開後再進來會是全新的人。'
    if (!confirm(msg)) return
    await leaveRoom()
    goLobby()
}

// ── 初始化 ────────────────────────────────────────────────────────
onMounted(() => {
    const roomId = (route.query.id || '').toUpperCase()
    const nickname = route.query.nickname?.trim() || getSavedNickname()
    const isCreating = route.query.create === '1'
    const maxPlayers = parseInt(route.query.max) || 4

    if (!roomId) { router.push({ name: 'mountain-lodge' }); return }

    if (!nickname) {
        showNicknameOverlay.value = true
        nextTick(() => overlayInputRef.value?.focus())
        return
    }

    // 建立房間後立刻把 create=1 從網址移除，避免 F5 重整時重建
    if (isCreating) {
        router.replace({ name: 'mountain-lodge-room', query: { id: roomId, nickname } })
    }
    connect(roomId, nickname, isCreating, maxPlayers)
})

onUnmounted(() => {
    clearTimeout(_toastTimer)
    disconnect() // 瀏覽器返回鍵離開頁面時也要斷線，避免留下幽靈在線玩家
})
</script>
