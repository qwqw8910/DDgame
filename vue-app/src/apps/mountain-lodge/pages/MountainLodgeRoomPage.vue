<template>
    <div class="lodge-bg flex h-[100dvh] w-full flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]" :style="{ '--lodge-pattern': `url(${PATTERN_BG_IMG})` }">
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />

        <!-- 共用房間頂列；別館專屬按鈕（音效、故事、角色、備忘）放在 #actions -->
        <RoomHeader title="山中別館" :room-id="roomState.roomId" :progress="inGame ? phaseLabel : ''"
            @leave="goHome" @invite="handleCopyLink">
            <template #actions="{ btnClass }">
                <LodgeSoundPanel :btn-class="btnClass" />
                <button type="button" :class="btnClass" title="故事背景" aria-label="故事背景" @click="openGuide('story')">📜</button>
                <button type="button" :class="btnClass" title="角色介紹" aria-label="角色介紹" @click="openGuide('roles')">🎭</button>
                <!-- 手機直式的備忘入口（桌面／橫向用右下角浮動按鈕），避免蓋住底部操作按鈕 -->
                <button v-if="canTakeNotes" type="button" :class="[btnClass, 'relative side:hidden']" title="備忘錄" aria-label="備忘錄"
                    :aria-expanded="showNotes" @click="showNotes = !showNotes">
                    📝<span v-if="notes" class="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-neon-cyan" aria-hidden="true"></span>
                </button>
            </template>
            <template #players="{ btnClass }">
                <RoomPlayerPanel :players="roomState.players" :my-id="roomState.myPlayerId"
                    :host-id="roomState.room?.host_player_id" :is-host="roomState.isHost" :trigger-class="btnClass"
                    :confirm-fn="confirm" :kick-locked-ids="kickLockedIds" kick-locked-hint="遊戲進行中無法踢出參賽者（離線的玩家會自動代傳）"
                    @kick="id => kickPlayer(id)" @transfer-host="id => transferHost(id)" />
            </template>
        </RoomHeader>

        <!-- 說明彈窗：入口頁與房間頁共用同一套（房間頁會標示本局出現的角色） -->
        <LodgeGuideModal v-model="showGuide" :initial-tab="guideTab" :active-roles="view?.levelRoles ?? []" />

        <!-- 載入中 -->
        <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
            <span class="spinner mb-3.5"></span>
            <p class="text-body text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出 / 無法加入（暱稱重複不算，留在暱稱遮罩上改名） -->
        <RoomBlocked v-else-if="state.kicked || (state.error && !roomState.room && !nicknameTaken)" :kicked="!!state.kicked"
            :message="state.kicked || state.error" @back="goLobby" />

        <!-- 暱稱遮罩 -->
        <RoomNicknameGate v-else-if="showNicknameOverlay || nicknameTaken" :server-error="nicknameTaken ? state.error : ''"
            title="山中別館" :room-id="(route.query.id || '').toUpperCase()" :max-length="NICKNAME_MAX"
            @submit="joinWithNickname" />

        <main v-else-if="roomState.room && view"
            :class="inGame
                ? 'flex min-h-0 w-full flex-1 flex-col gap-2 overflow-hidden p-2 sm:p-3'
                : 'mx-auto w-full min-h-0 flex-1 max-w-3xl lg:max-w-6xl overflow-y-auto overflow-x-hidden px-3 sm:px-4 py-4 flex flex-col gap-4'">

            <!-- 開票階段：有能力的人醒目提示 -->
            <div v-if="canActNow" class="shrink-0 animate-ability-glow rounded-xl border border-amber-300/70 bg-amber-400/15 px-3 py-1.5 text-center text-sm font-bold text-amber-200" role="alert">
                ⚡ 你是{{ ROLES[abilityRole].name }}！現在可以發動能力，剩 {{ Math.ceil(remaining) }} 秒（在操作區發動，也可以選擇不公開）
            </div>

            <!-- 觀戰提示 -->
            <RoomSpectatorBar v-if="roomState.isSpectator" class="shrink-0"
                :can-join="roomState.spectatorCanJoin || phase === 'lobby'"
                message="你正在觀戰（牌局進行中），看不到任何人的手牌。" @join="upgradeFromSpectator" />

            <!-- ═════════════ 大廳 ═════════════ -->
            <LodgeLobbyPanel v-if="phase === 'lobby'" :view="view" :room-state="roomState"
                :need-players="needPlayers" :player-limit="playerLimit" :pending="pending"
                @copy-link="handleCopyLink" @settings="setSettings" @start="guard(startGame)" />

            <!-- ═════════════ 牌局進行中 / 結算 ═════════════ -->
            <template v-else>
                <!-- 狀態列 -->
                <LodgeStatusBar />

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
                            :pass-step="result ? null : passStepOf(p.id)"
                            :reveal-delay="revealDelayOf(i)"
                            @select="selectSeat(p.id)" />
                        <div v-else class="rounded-xl border border-dashed border-border/40" aria-hidden="true"></div>
                    </template>
                    <LodgeSeat :location="LODGE_ROOM" :has-card="view.lodgeRoomFilled"
                        :revealed-card="result?.lodgeRoomCard ?? null"
                        :selectable="isSeatSelectable(LODGE_ROOM_ID)" :selected="isSeatSelected(LODGE_ROOM_ID)"
                        :vote-count="showVoteCounts ? result.voteCounts[LODGE_ROOM_ID] : null"
                        :boiler="!!result && result.boilerIds.includes(LODGE_ROOM_ID)"
                        :pass-step="result ? null : passStepOf(LODGE_ROOM_ID)"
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

                <!-- 我的區域（各階段的操作面板在內部，資料由 useLodgeRoom 的 context 提供） -->
                <LodgeMyArea v-if="view.me && !result" />

                <!-- 房主控制 -->
                <section v-if="roomState.isHost && hostControlsVisible" class="flex flex-wrap gap-2 justify-center">
                    <button v-if="phase === 'passing' && actorOffline" class="btn-secondary" :disabled="pending" @click="autoPlay">
                        代 {{ nameOf(view.actorId) }}（離線）立刻隨機傳牌
                    </button>
                    <button v-if="phase === 'discussion'" class="btn-secondary" :disabled="pending" @click="endDiscussion">提前進入投票</button>
                    <button v-if="phase === 'voting'" class="btn-secondary" :disabled="pending" @click="forceResult">強制開票</button>
                    <button v-if="phase === 'reveal'" class="btn-secondary" :disabled="pending" @click="forceResult">直接結算</button>
                </section>

                <!-- 開票與結算：誰投了哪裡全部公開，能力公開即時顯示 -->
                <LodgeBallots v-if="showBallots" />

                <!-- 傳牌路線：誰把牌傳給誰是公開資訊（牌的內容與留了哪張，結算時由回放揭露） -->
                <section v-if="passLog.length && ['discussion', 'voting', 'reveal'].includes(phase)" class="game-card py-3">
                    <h3 class="m-0 mb-2 text-sm font-semibold text-label">傳牌路線（公開）</h3>
                    <LodgePassRoute />
                </section>

                    <!-- 結算：真相回放（全螢幕面板）與再來一局 -->
                    <section v-if="phase === 'result' && result" class="flex shrink-0 flex-col gap-2">
                        <button class="btn-primary btn-full" @click="showReplay = true">真相回放</button>
                        <button v-if="roomState.isHost" class="btn-secondary btn-full" :disabled="pending" @click="playAgain">再來一局</button>
                        <p v-else class="m-0 text-center text-sm text-body">等待房主開啟下一局…</p>
                    </section>
                </div>
                </div>

                <!-- 真相回放：全螢幕面板，面板內部捲動 -->
                <LodgeReplayModal v-if="phase === 'result' && result && showReplay" :result="result" @close="showReplay = false" />
            </template>
        </main>

        <!-- 已進房但還沒收到第一包 state：先佔好 4×2 盤面的位置，版面不會跳動 -->
        <main v-else-if="roomState.room" class="flex min-h-0 w-full flex-1 flex-col gap-2 p-2 sm:p-3" aria-busy="true" aria-label="載入牌桌中">
            <div class="grid min-h-0 flex-1 grid-cols-4 grid-rows-2 gap-[clamp(4px,1vw,12px)]">
                <div v-for="i in 8" :key="i" class="animate-pulse rounded-xl bg-card-solid" aria-hidden="true"></div>
            </div>
        </main>

        <!-- 階段切換的眼皮轉場 -->
        <LodgeEyelids :play-key="blinkKey" />
        <LodgePhaseBanner :play-key="phaseBanner.key" :icon="phaseBanner.icon" :text="phaseBanner.text" :sub="phaseBanner.sub" />

        <!-- 能力公開彈窗（全員同步） -->
        <LodgeRevealModal :event="revealEvent" @close="nextReveal" />

        <!-- 備忘錄：開局到結算隨時可寫（只存在這個瀏覽器） -->
        <LodgeNotes v-if="canTakeNotes" v-model:open="showNotes" v-model:notes="notes" />

        <ConfirmDialog />
        <AppToast :toast="toast" />
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getSavedNickname, saveNickname } from '@/shared/data/identity.js'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import RoomHeader from '@/shared/components/room/RoomHeader.vue'
import RoomBlocked from '@/shared/components/room/RoomBlocked.vue'
import RoomNicknameGate from '@/shared/components/room/RoomNicknameGate.vue'
import RoomSpectatorBar from '@/shared/components/room/RoomSpectatorBar.vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import AppToast from '@/shared/components/AppToast.vue'
import PartyAwards from '@/shared/components/PartyAwards.vue'
import { useConfirm } from '@/shared/composables/useConfirm.js'
import { useToast } from '@/shared/composables/useToast.js'
import { useMountainLodge } from '../composables/useMountainLodge.js'
import { useLodgeDarkTheme } from '../composables/useLodgeDarkTheme.js'
import { useLodgeRoom } from '../composables/useLodgeRoom.js'
import { useSound } from '../composables/useSound.js'
import LodgeSoundPanel from '../components/LodgeSoundPanel.vue'
import LodgeEyelids from '../components/LodgeEyelids.vue'
import LodgeSeat from '../components/LodgeSeat.vue'
import LodgeBoiler from '../components/LodgeBoiler.vue'
import LodgeGuideModal from '../components/LodgeGuideModal.vue'
import LodgeRevealModal from '../components/LodgeRevealModal.vue'
import LodgePhaseBanner from '../components/LodgePhaseBanner.vue'
import LodgeLobbyPanel from '../components/LodgeLobbyPanel.vue'
import LodgeStatusBar from '../components/LodgeStatusBar.vue'
import LodgeResultBanner from '../components/LodgeResultBanner.vue'
import LodgeMyArea from '../components/LodgeMyArea.vue'
import LodgeBallots from '../components/LodgeBallots.vue'
import LodgePassRoute from '../components/LodgePassRoute.vue'
import LodgeReplayModal from '../components/LodgeReplayModal.vue'
import LodgeNotes from '../components/LodgeNotes.vue'
import { PATTERN_BG_IMG, ROLES, LODGE_ROOM, LODGE_ROOM_ID, NICKNAME_MAX } from '../data/constants.js'

const route = useRoute()
const router = useRouter()
const confirm = useConfirm()
const { toast, showToast } = useToast()

const api = useMountainLodge()
const {
    state, roomState, connect, setSettings, startGame, clearError, clearNotice, disconnect, copyInviteLink,
    kickPlayer, transferHost, leaveRoom, upgradeFromSpectator,
} = api

// ── 主題（固定深色）──────────────────────────────────────────────
useLodgeDarkTheme()

// ── 視圖衍生資料與操作（建立順序固定在 useLodgeRoom 內，並 provide 給子元件）──
const {
    view, phase, result, myId, needPlayers, playerLimit, nameOf, locationOf, cardOf,
    boardSlots, inGame, passLog, passStepOf, actorOffline, hostControlsVisible,
    abilityRole, showVoteCounts, showBallots, canActNow, iWon, phaseLabel, resultReason, remaining,
    revealEvent, nextReveal, revealDelayOf, phaseBanner,
    showReplay, showNotes, notes, pending, guard,
    isSeatSelectable, isSeatSelected, selectSeat,
    autoPlay, endDiscussion, forceResult, playAgain,
} = useLodgeRoom({ api, showToast, confirm })

const { play } = useSound()

// ── 說明彈窗（入口頁同一套）──────────────────────────────────────
const showGuide = ref(false)
const guideTab = ref('story')
function openGuide(tab) {
    guideTab.value = tab
    showGuide.value = true
}

const canTakeNotes = computed(() => phase.value !== 'lobby' && !!view.value?.me)
// 遊戲進行中不能踢參賽者：一人被踢等於一人離開，改由離線代傳處理
const kickLockedIds = computed(() =>
    phase.value !== 'lobby' && phase.value !== 'result' ? (view.value?.order ?? []) : [])

// ── 暱稱遮罩 ──────────────────────────────────────────────────────
const showNicknameOverlay = ref(false)
// 進房時暱稱被用走了：留在遮罩上換一個，而不是丟到「無法進入」
const nicknameTaken = computed(() => state.errorCode === 'NICKNAME_TAKEN' && !roomState.room)
function joinWithNickname(nickname) {
    clearError()
    saveNickname(nickname)
    showNicknameOverlay.value = false
    connect((route.query.id || '').toUpperCase(), nickname, false)
}

// ── 眼皮轉場：只在第一次進入牌局（開局）時播放 ──────────────────
const blinkKey = ref(0)
watch(phase, (p, old) => { if (old === 'lobby' && p === 'passing') blinkKey.value++ })

// ── 通知 / 錯誤 ───────────────────────────────────────────────────
watch(() => state.notice, (msg) => {
    if (msg) { showToast(msg, 'info', 4500); clearNotice() }
})
watch(() => state.error, (msg) => {
    if (msg && roomState.room) { showToast(msg, 'error'); clearError() }
})

async function handleCopyLink() {
    if (await copyInviteLink()) showToast('邀請連結已複製', 'success')
    else showToast(`無法自動複製，請告訴朋友房號 ${roomState.roomId}`, 'error', 5000)
}

// ── 離開 ──────────────────────────────────────────────────────────
function goLobby() {
    disconnect()
    router.push({ name: 'mountain-lodge' })
}
async function goHome() {
    const playing = phase.value !== 'lobby' && phase.value !== 'result' && !!view.value?.me
    const ok = await confirm(playing
        ? { title: '要離開牌局嗎？', message: '離開後你的位置會由系統代傳／棄票，其他人可以繼續（在線玩家剩不到 2 位才會中止），你無法再回到這一局。', confirmText: '離開', danger: true }
        : { title: '確定要離開房間嗎？', message: '離開後再進來會是全新的人。', confirmText: '離開', danger: true })
    if (!ok) return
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
        return
    }

    // 建立房間後立刻把 create=1 從網址移除，避免 F5 重整時重建
    if (isCreating) {
        router.replace({ name: 'mountain-lodge-room', query: { id: roomId, nickname } })
    }
    connect(roomId, nickname, isCreating, maxPlayers)
})

onUnmounted(() => {
    disconnect() // 瀏覽器返回鍵離開頁面時也要斷線，避免留下幽靈在線玩家
})
</script>
