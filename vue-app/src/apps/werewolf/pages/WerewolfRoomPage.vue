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
                <template #player-prefix="{ player }">
                    <span v-if="view.looks?.[player.id]" class="size-3 shrink-0 rounded-full ring-1 ring-black/30"
                        :style="{ background: COLOR_HEX[view.looks[player.id].color] }" aria-hidden="true"></span>
                </template>
                <!-- 角色是每個人自己的設定，不屬於房主的「遊戲設定」 -->
                <template #after-players>
                    <WolfLookPicker :look="myLook" :looks="view.looks ?? {}" :names="lobbyNames" :my-id="myId"
                        :can-edit="canEditLook" :preview3d="viewMode.use3d.value" @choose="chooseLook" />

                    <!-- 營火廣場：開局前先玩玩（大廳沒有祕密可洩，只受冷卻限制）；2D 模式不顯示 -->
                    <section v-if="viewMode.supported && !viewMode.use3d.value" aria-label="營火廣場" class="mt-3 flex items-center justify-between gap-3 rounded-tile bg-raised p-5 shadow-(--shadow-tile) sm:mt-4">
                        <p class="m-0 min-w-0 text-base text-ink-muted">目前是 2D 座位格。開啟 3D 營火可以在開局前互丟東西。</p>
                        <button type="button" :class="[ghostBtnClass, 'shrink-0']" aria-pressed="false" aria-label="切換成 3D 營火" @click="viewMode.toggle()">開啟 3D</button>
                    </section>
                    <section v-else-if="viewMode.use3d.value && !roomState.isSpectator" aria-label="營火廣場" class="mt-3 flex flex-col gap-2 rounded-tile bg-raised p-5 shadow-(--shadow-tile) sm:mt-4">
                        <h3 class="m-0 flex items-baseline justify-between gap-2 font-display text-xl font-normal text-ink">營火廣場<span class="text-base text-ink-faint">開局前先玩玩</span></h3>
                        <p class="m-0 text-base text-ink-muted">丟東西、比動作、添柴，都不影響遊戲。</p>
                        <div class="grid h-[360px] grid-rows-[minmax(0,1fr)]">
                            <WolfCampfire v-bind="lobbyBoardProps" :gazes="fxGazes" @seat-click="onLobbySeat" @gaze="sendGaze" @fallback="on3dFallback" @toggle-mode="viewMode.toggle()" />
                        </div>
                        <WolfPlayBar :mode="playMode" :can-throw="canThrow" :can-fuel="canFuel" :aim="aim" :remaining="remaining_cd" :now="fxNow"
                            @emote="doEmote" @throw="startThrow" @fuel="doFuel" @cancel="cancelAim" />
                    </section>
                </template>
                <template #settings>
                    <WolfLobbySettings :view="view" :is-host="roomState.isHost" :board-text="boardText"
                        @settings="setSettings" @bots="setBots" @solo="startSolo" />
                </template>
            </RoomLobby>

            <!-- ═════════════ 牌局進行中 / 結算 ═════════════ -->
            <template v-else>
                <!-- 狀態列 -->
                <WolfStatusBar :view="view" :is-night="isNight" :status-label="statusLabel" :status-hint="statusHint" :narration="narration" :remaining="remaining" />

                <!-- 盤面（左／上）+ 我的操作區（右／下）：整塊固定在視窗內，不捲動 -->
                <div class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,46%)] gap-2 side:grid-cols-[minmax(0,1fr)_clamp(300px,32vw,400px)] side:grid-rows-1">

                    <!-- 座位盤面 -->
                    <!-- 3D 營火與 2D 格子 props / emit 相同，可互換；3D 載入失敗時自動退回 2D -->
                    <WolfCampfire v-if="viewMode.use3d.value" v-bind="boardProps" :offline-ids="offlineIds" :gazes="fxGazes" @seat-click="onBoardSeat" @gaze="sendGaze" @fallback="on3dFallback" @toggle-mode="viewMode.toggle()" />
                    <WolfBoard v-else v-bind="boardProps" @seat-click="onBoardSeat" />

                    <!-- 我的操作區：內容多時僅此區內部捲動 -->
                    <aside aria-label="我的操作區" class="flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain">
                        <!-- 2D 模式：切回 3D 營火的入口（3D 模式的切換鈕在盤面左上角） -->
                        <button v-if="viewMode.supported && !viewMode.use3d.value" type="button" :class="[ghostBtnClass, 'shrink-0 self-start']" aria-pressed="false"
                            aria-label="切換成 3D 營火" @click="viewMode.toggle()">切換成 3D 營火</button>
                        <!-- 互動列：動作、丟東西、添柴（2D / 3D 共用） -->
                        <WolfPlayBar :mode="playMode" :can-throw="canThrow" :can-fuel="canFuel" :aim="aim" :remaining="remaining_cd" :now="fxNow"
                            @emote="doEmote" @throw="startThrow" @fuel="doFuel" @cancel="cancelAim" />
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

                        <!-- 幽靈頻道：遺言／開槍結束後的出局者才有 -->
                        <WolfGhostPanel v-if="me?.ghost && phase !== 'finished'" :log="ghostLog" :name-of="seatLabel" @send="sendGhostChat2" />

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
import WolfCampfire from '../components/WolfCampfire.vue'
import WolfLookPicker from '../components/WolfLookPicker.vue'
import WolfPlayBar from '../components/WolfPlayBar.vue'
import WolfGhostPanel from '../components/WolfGhostPanel.vue'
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
import { useWwVoice } from '../composables/useWwVoice.js'
import { useWwViewMode } from '../composables/useWwViewMode.js'
import { useWwLook } from '../composables/useWwLook.js'
import { useWwPlay } from '../composables/useWwPlay.js'
import { ROLES, ROLE_ORDER, BOARDS, BOARD_SIZES, MIN_SIZE, MAX_SIZE, PHASE_LABELS } from '../data/constants.js'
import { BG } from '../data/assets.js'
import { COLOR_HEX } from '../data/looks.js'
import { ghostBtnClass } from '../data/ui.js'

const DAY_PANEL_PHASES = ['dawn', 'lastwords', 'hunter', 'speak', 'pk']

useWerewolfDarkTheme()

const route = useRoute()
const router = useRouter()

const {
    state, roomState, connect,
    setSettings, setLook, setBots, startGame, confirmRole, setPrank, nightAct, guess, prankVerdict, wolfChat, endSpeech, endLastWords, hunterShoot, vote, playAgain,
    clearError, clearNotice, disconnect, copyInviteLink,
    kickPlayer, transferHost, leaveRoom, upgradeFromSpectator,
    sendHead, sendEmote, sendThrow, sendFuel, sendGhostChat, onInteraction,
} = useWerewolf()

const sound = useWwSound()
const { play } = sound
const { notify } = useWwNotify()
const voice = useWwVoice()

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
// 單人試玩（測試環境）：機器人補到至少 6 人，馬上開局；兩個事件依序送出，伺服器照順序處理
function startSolo() {
    setBots(Math.max(MIN_SIZE, roomState.players.length))
    startGame()
}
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
const { statusLabel, statusHint, nightStepText, dawnText, narration } = useWwStatusText({ view, phase, me, isNight, inPrelude, votedIds, seatLabel })
const {
    picked, prankText, witchPoisonMode, chosenId, canVote, pick, onSeatClick, togglePoison, focusId, focusSeat, tags, toggleTag,
} = useWwSeatPick({ roomState, view, phase, me, myId, seatById, inPrelude, nightAct, play })
const {
    showMission, mateNames, missionConfirmLabel, confirmFromMission, actingNow, actionCardEl, prankTargetSpeaking, canVerdict, prankHint,
} = useWwMission({ view, phase, me, myId, mateIds, seatLabel, isSpeaker, inPrelude, confirmRole })
const { announce } = useWwAnnounce({ view, phase, seatLabel, play })

// ── 盤面模式（3D 營火 / 2D 座位格）與角色外觀 ─────────────────────────
const viewMode = useWwViewMode()
const boardProps = computed(() => ({
    view: view.value, phase: phase.value, me: me.value, myId: myId.value, isNight: isNight.value, mateIds: mateIds.value, votedIds: votedIds.value,
    seatById: seatById.value, isSpeaker, pick: pick.value, chosenId: chosenId.value, tags, inPrelude: inPrelude.value,
    remaining: remaining.value, announce: announce.value,
    fxEvents: fx.value, stains, aiming: !!aim.value,
}))
// ── 互動（動作、丟東西、添柴、轉頭、幽靈頻道）──────────────────────────
const {
    aim, fx, stains, gazes: fxGazes, ghostLog, now: fxNow, mode: playMode, canThrow, canFuel, remaining: remaining_cd,
    doEmote, startThrow, doFuel, cancelAim, aimAt, sendGaze, sendGhostChat: sendGhostChat2,
} = useWwPlay({
    view, phase, me, myId, roomState, inPrelude, seatById, isSpeaker, showToast,
    api: { sendHead, sendEmote, sendThrow, sendFuel, sendGhostChat, onInteraction },
})
// 選互動目標時，點座位（座位格、3D 標籤、座位條、3D 角色）先交給互動；否則是一般的選人
const onBoardSeat = s => { if (!aimAt(s.id)) onSeatClick(s) }
const onLobbySeat = s => { aimAt(s.id) }
// 大廳的營火廣場：把房間裡的人（含機器人）排成一圈，用同一個 3D 盤面
const lobbySeats = computed(() => {
    const humans = roomState.players.map(p => ({ id: p.id, nickname: p.nickname, bot: false }))
    const bots = (view.value?.bots ?? []).map(b => ({ id: b.id, nickname: b.nickname, bot: true }))
    return [...humans, ...bots].map((p, i) => ({
        id: p.id, nickname: p.nickname, seatNo: i + 1, alive: true, left: false, bot: p.bot, cause: null, role: null, look: view.value?.looks?.[p.id],
    }))
})
const lobbyBoardProps = computed(() => ({
    view: { ...view.value, seats: lobbySeats.value }, phase: 'lobby', me: null, myId: myId.value, isNight: false, // 大廳用白天燈光，免得誤以為已經入夜
    mateIds: [], votedIds: [],
    seatById: Object.fromEntries(lobbySeats.value.map(s => [s.id, s])), isSpeaker: () => false, pick: null, chosenId: null, tags: {},
    inPrelude: false, remaining: 0, announce: null, fxEvents: fx.value, stains, aiming: !!aim.value,
}))

const offlineIds = computed(() => roomState.players.filter(p => p.is_online === false).map(p => p.id))
function on3dFallback(reason) {
    viewMode.reportFailure(reason)
    showToast('3D 營火無法使用，已改用 2D 座位格', 'info')
}
const { current: myLook, choose: chooseLook, canEdit: canEditLook } = useWwLook({ view, phase, myId, roomState, sendLook: setLook })
const lobbyNames = computed(() => ({
    ...Object.fromEntries(roomState.players.map(p => [p.id, p.nickname])),
    ...Object.fromEntries((view.value?.bots ?? []).map(b => [b.id, b.nickname])),
}))

function guessSeat(id) {
    guess(me.value?.guess === id ? null : id)
    play('select')
}

// ── 階段提示：環境音、音效、眼皮轉場、輪到我時閃爍與通知 ───────────────
const { lidKey, lidText, banner, edgeFlash } = useWwPhaseCues({
    phase, view, me, myId, iWon, isNight, remaining, inPrelude, canVote, isSpeaker, sound, notify, voice,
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
