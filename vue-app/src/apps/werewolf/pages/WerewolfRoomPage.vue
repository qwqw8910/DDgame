<template>
    <div class="relative isolate flex h-[100dvh] w-full flex-col overflow-hidden font-text text-ink transition-colors duration-700 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
        :class="isNight ? 'bg-[#070b14]' : 'bg-canvas'">
        <!-- 日夜背景：低不透明度鋪底，不影響文字對比（素材登記在 data/assets.js） -->
        <img v-if="bgSrc" :src="bgSrc" alt="" draggable="false" aria-hidden="true"
            class="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-20 transition-opacity duration-700" />
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />

        <RoomHeader title="月夜村莊" :room-id="roomState.roomId" :progress="headerProgress"
            @leave="goHome" @invite="handleCopyLink">
            <template #actions="{ btnClass }">
                <WolfSoundPanel :btn-class="btnClass" />
                <button type="button" :class="btnClass" aria-label="規則說明" title="規則說明" @click="showGuide = true">
                    <RoomIcon name="book" />
                </button>
            </template>
            <template #players="{ btnClass }">
                <RoomPlayerPanel :players="roomState.players" :my-id="roomState.myPlayerId"
                    :host-id="roomState.room?.host_player_id" :is-host="roomState.isHost" :trigger-class="btnClass"
                    @kick="id => kickPlayer(id)" @transfer-host="id => transferHost(id)" />
            </template>
        </RoomHeader>

        <!-- 日夜交替的眼皮轉場 -->
        <WolfEyelids :play-key="lidKey" :text="lidText" />
        <WolfPhaseBanner :banner="banner" />

        <!-- 規則說明 -->
        <WolfGuideModal v-model="showGuide" />

        <!-- 載入中 -->
        <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
            <div class="mb-3"><WwIcon id="night" :size="48" /></div>
            <span class="spinner mb-3.5"></span>
            <p class="text-body text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出 / 無法加入 -->
        <RoomBlocked v-else-if="state.kicked || (state.error && !roomState.room && !nicknameTaken)" :kicked="!!state.kicked"
            :message="state.kicked || state.error" @back="goLobby" />

        <!-- 暱稱遮罩 -->
        <RoomNicknameGate v-else-if="showNicknameOverlay || nicknameTaken" :server-error="nicknameTaken ? state.error : ''"
            title="月夜村莊" :room-id="(route.query.id || '').toUpperCase()"
            hint="請使用和 Discord 相同的暱稱，大家才認得出你。" @submit="joinWithNickname" />

        <main v-else-if="roomState.room && view" class="flex min-h-0 w-full flex-1 flex-col gap-2"
            :class="phase === 'lobby' ? 'mx-auto max-w-3xl overflow-y-auto p-3' : 'overflow-hidden p-2 sm:p-3'">

            <RoomSpectatorBar v-if="roomState.isSpectator && phase !== 'lobby'" class="shrink-0"
                message="你正在觀戰：只看得到公開資訊，不能行動。"
                :can-join="roomState.spectatorCanJoin" @join="upgradeFromSpectator" />

            <!-- ═════════════ 大廳 ═════════════ -->
            <RoomLobby v-if="phase === 'lobby'" class="flex-1" :room-id="roomState.roomId" :players="roomState.players"
                :my-id="myId" :host-id="roomState.room.host_player_id" :is-host="roomState.isHost"
                :min-players="1" :max-players="roomState.room.max_players" start-label="開始遊戲" :start-blocker="startBlocker"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin"
                :players-count="`${totalPlayers} 人${view.bots.length ? `（含 ${view.bots.length} 個機器人）` : ''}`"
                @invite="handleCopyLink" @start="startGame" @join="upgradeFromSpectator">
                <template #settings>
                    <WolfLobbySettings :view="view" :is-host="roomState.isHost" :board-text="boardText"
                        @settings="setSettings" @bots="setBots" />
                </template>
            </RoomLobby>

            <!-- ═════════════ 牌局進行中 / 結算 ═════════════ -->
            <template v-else>
                <!-- 狀態列 -->
                <WolfStatusBar :view="view" :is-night="isNight" :status-label="statusLabel" :status-hint="statusHint" :remaining="remaining" />

                <!-- 盤面（左／上）+ 我的操作區（右／下）：整塊固定在視窗內，不捲動 -->
                <div class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,46%)] gap-2 side:grid-cols-[minmax(0,1fr)_clamp(300px,32vw,400px)] side:grid-rows-1">

                    <!-- 座位盤面 -->
                    <WolfBoard :view="view" :phase="phase" :me="me" :my-id="myId" :is-night="isNight" :mate-ids="mateIds" :voted-ids="votedIds"
                        :seat-by-id="seatById" :is-speaker="isSpeaker" :pick="pick" :chosen-id="chosenId" :tags="tags" :in-prelude="inPrelude"
                        :remaining="remaining" :announce="announce" @seat-click="onSeatClick" />

                    <!-- 我的操作區：內容多時僅此區內部捲動 -->
                    <aside aria-label="我的操作區" class="flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain">
                        <!-- 結算橫幅 -->
                        <WolfResultBanner v-if="phase === 'finished' && view.result" :result="view.result" :is-player="!!me" :i-won="iWon"
                            :is-host="roomState.isHost" @replay="showReplay = true" @again="playAgain" />
                        <PartyAwards v-if="phase === 'finished' && view.result" :key="view.gameNo" :awards="view.result.awards"
                            :name-of="seatLabel" title="月夜村莊・本局頒獎" @card="play('turn')" />

                        <!-- 我的身份 -->
                        <WolfMyIdentity :me="me" :seat-label="seatLabel" @mission="showMission = true" />

                        <!-- 快速陣營標記：點座位後出現，只有自己看得到，不送伺服器 -->
                        <WolfTagPanel v-if="focusSeat" :seat="focusSeat" :tags="tags" :seat-label="seatLabel"
                            @close="focusId = null" @toggle="toggleTag" />

                        <!-- 各階段操作 -->
                        <div ref="actionCardEl" class="flex shrink-0 flex-col gap-3 rounded-tile bg-raised p-3 shadow-(--shadow-tile)">
                            <!-- 發牌 -->
                            <WolfDealingPanel v-if="phase === 'dealing'" v-model:prank-text="prankText" :me="me" :picked="picked" :seat-label="seatLabel"
                                @mission="showMission = true" @set-prank="setPrank" @confirm-role="confirmRole" />

                            <!-- 夜晚 -->
                            <WolfNightPanel v-else-if="phase === 'night'" :view="view" :me="me" :my-id="myId" :picked="picked"
                                :in-prelude="inPrelude" :acting-now="actingNow" :night-step-text="nightStepText"
                                :witch-poison-mode="witchPoisonMode" :seat-label="seatLabel"
                                @night-act="nightAct" @toggle-poison="togglePoison" @guess="guessSeat" @wolf-chat="wolfChat" />

                            <!-- 天亮 / 遺言 / 獵人 / 發言 -->
                            <WolfDayPanel v-else-if="DAY_PANEL_PHASES.includes(phase)" :view="view" :phase="phase" :me="me" :my-id="myId" :picked="picked"
                                :dawn-text="dawnText" :seat-label="seatLabel"
                                @end-last-words="endLastWords" @hunter-shoot="hunterShoot" @end-speech="endSpeech" />

                            <!-- 投票 / 放逐結果 -->
                            <WolfVotePanel v-else-if="phase === 'vote' || (phase === 'exile' && view.lastVote)" :view="view" :phase="phase" :me="me"
                                :can-vote="canVote" :picked="picked" :voted-ids="votedIds" :seat-label="seatLabel" @vote="vote" />

                            <!-- 結算 -->
                            <template v-else-if="phase === 'finished'">
                                <p class="m-0 text-base text-ink-muted">身份已全部公開，點「真相回放」看整局經過。</p>
                            </template>
                        </div>

                        <!-- 搗亂者：對方發言時表態，全場會看到公告 -->
                        <WolfPrankPanel v-if="me?.prank && phase !== 'dealing' && phase !== 'finished'" :prank="me.prank"
                            :target-speaking="prankTargetSpeaking" :can-verdict="canVerdict" :hint="prankHint" :seat-label="seatLabel" @verdict="prankVerdict" />

                        <p v-if="!focusSeat && phase !== 'finished'" class="m-0 shrink-0 px-1 text-base text-ink-faint">🏷️ 點任何座位，可以貼只有你看得到的標記（預言家、疑狼…）。</p>

                        <p v-if="me && !me.alive && phase !== 'finished'" class="m-0 shrink-0 rounded-tile bg-raised p-3 text-base text-ink-muted shadow-(--shadow-tile)">
                            你已出局。請保持安靜，不要在語音裡透露任何資訊。
                        </p>
                    </aside>
                </div>
            </template>
        </main>

        <!-- 我的任務卡 -->
        <MissionCard :open="showMission && !state.kicked && !!roomState.room" :role="me?.role" :win-mode="view?.winMode" :mates="mateNames"
            :seconds="phase === 'dealing' ? Math.max(0, remaining) : 0" :confirm-label="missionConfirmLabel"
            @close="showMission = false" @confirm="confirmFromMission" />

        <WolfReplay v-if="view?.result" :open="showReplay" :result="view.result" :seats="view.seats" @close="showReplay = false" />

        <!-- 輪到我發言：畫面邊緣閃一下 -->
        <div v-if="edgeFlash" class="pointer-events-none fixed inset-0 z-[60] animate-pulse shadow-[inset_0_0_0_6px_var(--color-lemon),inset_0_0_80px_var(--color-lemon)] motion-reduce:animate-none" aria-hidden="true"></div>

        <Transition name="toast">
            <div v-if="toast.show" :class="['toast', 'show', toast.type]">{{ toast.msg }}</div>
        </Transition>
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getSavedNickname, saveNickname } from '@/shared/data/identity.js'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import RoomHeader from '@/shared/components/room/RoomHeader.vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import RoomLobby from '@/shared/components/room/RoomLobby.vue'
import RoomNicknameGate from '@/shared/components/room/RoomNicknameGate.vue'
import RoomBlocked from '@/shared/components/room/RoomBlocked.vue'
import RoomSpectatorBar from '@/shared/components/room/RoomSpectatorBar.vue'
import WwIcon from '../components/WwIcon.vue'
import MissionCard from '../components/MissionCard.vue'
import WolfReplay from '../components/WolfReplay.vue'
import WolfSoundPanel from '../components/WolfSoundPanel.vue'
import WolfEyelids from '../components/WolfEyelids.vue'
import WolfPhaseBanner from '../components/WolfPhaseBanner.vue'
import WolfGuideModal from '../components/WolfGuideModal.vue'
import WolfLobbySettings from '../components/WolfLobbySettings.vue'
import WolfStatusBar from '../components/WolfStatusBar.vue'
import WolfBoard from '../components/WolfBoard.vue'
import WolfResultBanner from '../components/WolfResultBanner.vue'
import PartyAwards from '@/shared/components/PartyAwards.vue'
import WolfMyIdentity from '../components/WolfMyIdentity.vue'
import WolfTagPanel from '../components/WolfTagPanel.vue'
import WolfDealingPanel from '../components/WolfDealingPanel.vue'
import WolfNightPanel from '../components/WolfNightPanel.vue'
import WolfDayPanel from '../components/WolfDayPanel.vue'
import WolfVotePanel from '../components/WolfVotePanel.vue'
import WolfPrankPanel from '../components/WolfPrankPanel.vue'
import { useWerewolf } from '../composables/useWerewolf.js'
import { useWerewolfDarkTheme } from '../composables/useWerewolfDarkTheme.js'
import { useWwSound } from '../composables/useWwSound.js'
import { useWwNotify } from '../composables/useWwNotify.js'
import { useWwView } from '../composables/useWwView.js'
import { useWwToast } from '../composables/useWwToast.js'
import { useWwClock } from '../composables/useWwClock.js'
import { useWwStatusText } from '../composables/useWwStatusText.js'
import { useWwSeatPick } from '../composables/useWwSeatPick.js'
import { useWwMission } from '../composables/useWwMission.js'
import { useWwAnnounce } from '../composables/useWwAnnounce.js'
import { useWwPhaseCues } from '../composables/useWwPhaseCues.js'
import { ROLES, ROLE_ORDER, BOARDS, BOARD_SIZES, MIN_SIZE, MAX_SIZE, PHASE_LABELS } from '../data/constants.js'
import { BG } from '../data/assets.js'

const DAY_PANEL_PHASES = ['dawn', 'lastwords', 'hunter', 'speak', 'pk']

useWerewolfDarkTheme()

const route = useRoute()
const router = useRouter()

const {
    state, roomState, connect,
    setSettings, setBots, startGame, confirmRole, setPrank, nightAct, guess, prankVerdict, wolfChat, endSpeech, endLastWords, hunterShoot, vote, playAgain,
    clearError, clearNotice, disconnect, copyInviteLink,
    kickPlayer, transferHost, leaveRoom, upgradeFromSpectator,
} = useWerewolf()

const sound = useWwSound()
const { play } = sound
const { notify } = useWwNotify()

// 以下 composable 有先後依賴：watch 的來源在建立時就會執行，只能引用上面已宣告的值
const { view, phase, me, myId, isNight, iWon, mateIds, votedIds, seatById, seatLabel, isSpeaker } = useWwView({ state, roomState })
const { toast, showToast } = useWwToast({ state, roomState, me, clearNotice, clearError })

// ── 暱稱遮罩 ──────────────────────────────────────────────────────
const showNicknameOverlay = ref(false)
const nicknameTaken = computed(() => state.errorCode === 'NICKNAME_TAKEN' && !roomState.room)
function joinWithNickname(nickname) {
    clearError()
    saveNickname(nickname)
    showNicknameOverlay.value = false
    connect((route.query.id || '').toUpperCase(), nickname, false)
}

// ── 畫面開關與背景 ────────────────────────────────────────────────
const showGuide = ref(false)
const showReplay = ref(false)
const bgSrc = computed(() => {
    if (phase.value === 'lobby') return null
    const b = isNight.value ? BG.night : BG.day
    return b.img ? b.src : null
})
watch(phase, (p, old) => { if (p !== 'finished') showReplay.value = false; if (old === 'lobby' && p === 'dealing') showToast('遊戲開始！先看一下你的身份', 'info') })

// ── 大廳 ──────────────────────────────────────────────────────────
const totalPlayers = computed(() => roomState.players.length + (view.value?.bots.length ?? 0))
const startBlocker = computed(() => (BOARD_SIZES.includes(totalPlayers.value)
    ? ''
    : `目前 ${totalPlayers.value} 人，需要 ${MIN_SIZE}～${MAX_SIZE} 人才能開始${view.value?.devBots ? '（可用測試機器人補滿）' : ''}`))
const boardText = computed(() => {
    const b = BOARDS[totalPlayers.value]
    if (!b) return `人數 ${MIN_SIZE}～${MAX_SIZE} 人，角色會依人數自動配置`
    return `${b.name}（${totalPlayers.value} 人）：${ROLE_ORDER.filter(k => b.roles[k]).map(k => `${ROLES[k].name}×${b.roles[k]}`).join('、')}`
})
const headerProgress = computed(() => {
    if (!view.value || phase.value === 'lobby') return ''
    if (phase.value === 'finished') return '結算'
    return `第 ${view.value.round} ${isNight.value ? '夜' : '天'}・${PHASE_LABELS[phase.value]}`
})

// ── 倒數、狀態文字、座位互動、任務卡、公告 ─────────────────────────
const { inPrelude, remaining } = useWwClock({ view, phase })
const { statusLabel, statusHint, nightStepText, dawnText } = useWwStatusText({ view, phase, me, isNight, inPrelude, votedIds, seatLabel })
const {
    picked, prankText, witchPoisonMode, chosenId, canVote, pick, onSeatClick, togglePoison, focusId, focusSeat, tags, toggleTag,
} = useWwSeatPick({ roomState, view, phase, me, myId, seatById, inPrelude, nightAct, play })
const {
    showMission, mateNames, missionConfirmLabel, confirmFromMission, actingNow, actionCardEl, prankTargetSpeaking, canVerdict, prankHint,
} = useWwMission({ view, phase, me, myId, mateIds, seatLabel, isSpeaker, inPrelude, confirmRole })
const { announce } = useWwAnnounce({ view, phase, seatLabel, play })

function guessSeat(id) {
    guess(me.value?.guess === id ? null : id)
    play('select')
}

// ── 階段提示：環境音、音效、眼皮轉場、輪到我時閃爍與通知 ───────────────
const { lidKey, lidText, banner, edgeFlash } = useWwPhaseCues({
    phase, view, me, myId, iWon, isNight, remaining, inPrelude, canVote, isSpeaker, sound, notify,
})

function handleCopyLink() {
    copyInviteLink()
    showToast('邀請連結已複製 🔗', 'success')
}

// ── 離開 ──────────────────────────────────────────────────────────
function goLobby() {
    disconnect()
    router.push({ name: 'werewolf' })
}
async function goHome() {
    const inGame = phase.value !== 'lobby' && phase.value !== 'finished' && !!me.value
    const msg = inGame ? '離開房間後你的座位會視為出局，確定要離開嗎？' : '確定要離開房間嗎？離開後再進來會是全新的人。'
    if (!confirm(msg)) return
    await leaveRoom()
    goLobby()
}

// ── 初始化 ────────────────────────────────────────────────────────
onMounted(() => {
    const roomId = (route.query.id || '').toUpperCase()
    const nickname = route.query.nickname?.trim() || getSavedNickname()
    const isCreating = route.query.create === '1'
    const maxPlayers = parseInt(route.query.max) || 9

    if (!roomId) { router.push({ name: 'werewolf' }); return }

    if (!nickname) {
        showNicknameOverlay.value = true
        return
    }

    // 建立房間後立刻把 create=1 從網址移除，避免 F5 重整時重建
    if (isCreating) {
        router.replace({ name: 'werewolf-room', query: { id: roomId, nickname } })
    }
    connect(roomId, nickname, isCreating, maxPlayers)
})

onUnmounted(() => {
    disconnect() // 瀏覽器返回鍵離開頁面時也要斷線，避免留下幽靈在線玩家
})
</script>
