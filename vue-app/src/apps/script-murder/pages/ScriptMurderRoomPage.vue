<template>
    <div class="sm-room relative flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas font-text text-ink pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />

        <RoomHeader title="劇本殺" :room-id="roomState.roomId" :progress="desktopGame ? '' : progressText(view)" :wide="desktopGame || desktopReveal"
            :show-theme="false" :show-invite="wideHeader" @leave="entry.leave" @invite="entry.invite">
            <!-- 電腦版：目前階段與提示放在左上角（手機版是內容區最上面那張卡） -->
            <template v-if="desktopGame" #info>
                <SmStageBar layout="info" v-bind="stage" />
            </template>
            <template #actions="{ btnClass }">
                <SmHeaderActions v-model:notes="showNotes" :btn-class="btnClass" :wide="wideHeader" :can-note="phase !== 'lobby' && isPlayer"
                    :has-prologue="hasPrologue" @prologue="showPrologue = true" @guide="showGuide = true" />
            </template>
            <template #players="{ btnClass }">
                <RoomPlayerPanel :players="roomState.players" :my-id="roomState.myPlayerId"
                    :host-id="roomState.room?.host_player_id" :is-host="roomState.isHost" :trigger-class="btnClass" :confirm-fn="confirm"
                    @kick="id => game.kickPlayer(id)" @transfer-host="id => game.transferHost(id)" />
            </template>
            <!-- 手機放不下全部按鈕：收進「更多」 -->
            <template v-if="!wideHeader" #end="{ btnClass }">
                <SmHeaderMenu :btn-class="btnClass" :room-id="roomState.roomId" :has-prologue="hasPrologue"
                    @invite="entry.invite" @prologue="showPrologue = true" @guide="showGuide = true" />
            </template>
        </RoomHeader>

        <!-- 規則與共同背景 -->
        <SmGuideModal v-model="showGuide" :script="view?.script" />

        <!-- 我的推理：推理板＋筆記（電腦浮動視窗、手機底部面板，只存在自己的瀏覽器） -->
        <SmNotes v-if="phase !== 'lobby' && isPlayer" v-model="showNotes" :view="view" :my-id="myId" :sheet="!isDesktop" :storage-key="`sm-notes:${roomState.roomId}:${view?.gameNo ?? 0}`" />

        <!-- 讀手冊前的故事前導：序章 → 序幕 -->
        <SmPrologue v-model="showPrologue" :script="view?.script" :role-id="view?.me?.roleId ?? ''" @done="markPrologueSeen" />

        <!-- 換幕過場 -->
        <SmActCurtain :view="view" />

        <!-- 載入中 -->
        <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
            <span class="spinner mb-3.5"></span>
            <p class="text-body text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出 / 無法加入 -->
        <RoomBlocked v-else-if="blocked" :kicked="!!state.kicked" :message="blocked" @back="entry.goLobby" />

        <!-- 暱稱遮罩 -->
        <RoomNicknameGate v-else-if="needNickname" :server-error="nicknameError" title="劇本殺" :room-id="roomCode"
            @submit="entry.joinWithNickname" />

        <main v-else-if="roomState.room && view" :class="['relative z-10 mx-auto flex min-h-0 w-full flex-1 flex-col gap-3 p-3',
            desktopGame ? 'overflow-hidden lg:px-4' : desktopReveal ? 'max-w-6xl overflow-y-auto lg:px-4' : 'max-w-3xl overflow-y-auto']">
            <RoomSpectatorBar v-if="!isPlayer && !isGm && phase !== 'lobby'"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin" @join="game.upgradeFromSpectator" />

            <!-- ═════════ 大廳 ═════════ -->
            <SmLobby v-if="phase === 'lobby'" class="flex-1" :view="view" :room="roomState" :game="game" :my-id="myId" @invite="entry.invite" />

            <!-- ═════════ 真相 ═════════ -->
            <SmReveal v-else-if="phase === 'reveal'" :key="view.gameNo" :view="view" :is-host="roomState.isHost" :my-id="myId"
                :live="revealLive" :storage-key="`sm-reveal:${roomState.roomId}:${view.gameNo}`" @restart="game.restart" />

            <!-- ═════════ 遊戲中 ═════════ -->
            <template v-else>
                <!-- 手機：上方進度卡＋底部固定操作列；電腦：按鈕列放在中間欄最下面 -->
                <template v-if="!desktopGame">
                    <SmStageCard :view="view" :is-host="roomState.isHost" :my-id="myId" />
                    <SmStageBar layout="dock" v-bind="stage" v-on="stageOn" />
                </template>

                <template v-if="isGm">
                    <SmGmDesktop v-if="desktopGame" :view="view" :my-id="myId" :is-host="roomState.isHost" @abort="confirmAbort">
                        <template #actions><SmStageBar layout="actions" v-bind="stage" v-on="stageOn" /></template>
                    </SmGmDesktop>
                    <SmGmMobile v-else :view="view" :my-id="myId" />
                </template>
                <SmGameDesktop v-else-if="desktopGame" v-model:mid-tab="midTab" :view="view" :game="game" :my-id="myId" :is-host="roomState.isHost"
                    :badges="badges" @abort="confirmAbort">
                    <template #actions><SmStageBar layout="actions" v-bind="stage" v-on="stageOn" /></template>
                </SmGameDesktop>
                <SmGameMobile v-else ref="mobileRef" v-model:tab="tab" :view="view" :game="game" :my-id="myId" :badges="badges" />
            </template>
        </main>

        <ConfirmDialog />
        <InviteDialog />
        <AppToast :toast="toast" />
    </div>
</template>

<script setup>
// 房間頁：只負責組裝。各階段的畫面在 components/，邏輯在 composables/（檔案地圖見 docs/script-murder/code-map.md）
import { ref, computed, watch, provide } from 'vue'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import InviteDialog from '@/shared/components/InviteDialog.vue'
import AppToast from '@/shared/components/AppToast.vue'
import RoomHeader from '@/shared/components/room/RoomHeader.vue'
import RoomNicknameGate from '@/shared/components/room/RoomNicknameGate.vue'
import RoomBlocked from '@/shared/components/room/RoomBlocked.vue'
import RoomSpectatorBar from '@/shared/components/room/RoomSpectatorBar.vue'
import { useConfirm } from '@/shared/composables/useConfirm.js'
import { useRoomEntry } from '@/shared/composables/useRoomEntry.js'
import { useMediaQuery } from '@/shared/composables/useMediaQuery.js'
import { useNow } from '@/shared/composables/useNow.js'
import SmLobby from '../components/room/SmLobby.vue'
import SmStageBar from '../components/room/SmStageBar.vue'
import SmStageCard from '../components/room/SmStageCard.vue'
import SmGameDesktop from '../components/room/SmGameDesktop.vue'
import SmGameMobile from '../components/room/SmGameMobile.vue'
import SmGmDesktop from '../components/gm/SmGmDesktop.vue'
import SmGmMobile from '../components/gm/SmGmMobile.vue'
import SmGuideModal from '../components/room/SmGuideModal.vue'
import SmPrologue from '../components/room/SmPrologue.vue'
import SmActCurtain from '../components/room/SmActCurtain.vue'
import SmHeaderActions from '../components/room/SmHeaderActions.vue'
import SmHeaderMenu from '../components/room/SmHeaderMenu.vue'
import SmNotes from '../components/board/SmNotes.vue'
import SmReveal from '../components/reveal/SmReveal.vue'
import { useScriptMurder } from '../composables/useScriptMurder.js'
import { useSmTheme } from '../composables/useSmTheme.js'
import { useSmTabs } from '../composables/useSmTabs.js'
import { useSmPrologue } from '../composables/useSmPrologue.js'
import { useSmRoomSound } from '../composables/useSmRoomSound.js'
import { useSmHostActions } from '../composables/useSmHostActions.js'
import { useSmBoard, SM_BOARD } from '../composables/useSmBoard.js'
import { SM_SCRIPT, SM_NOW } from '../data/constants.js'
import { SM_NAMES, SM_CAST, buildNameIndex, buildCast } from '../data/roleColors.js'
import { isPlaying, progressText } from '../data/view.js'

useSmTheme()
const confirm = useConfirm()
const game = useScriptMurder()
const { state, roomState } = game

const view = computed(() => state.view)
const phase = computed(() => view.value?.phase ?? 'lobby')
const myId = computed(() => roomState.myPlayerId)
const isPlayer = computed(() => phase.value === 'lobby'
    ? roomState.players.some(p => p.id === myId.value)
    : !!view.value?.me)
// 主持人（不參加遊戲的房主）：看得到全部，畫面換成 components/gm/
const isGm = computed(() => !!view.value?.gm)
const now = useNow()

// ── 進房、離開 ────────────────────────────────────────────────────
const entry = useRoomEntry(game, {
    lobbyRoute: 'script-murder', roomRoute: 'script-murder-room',
    canRename: () => phase.value === 'lobby', // 身分要保密：遊戲中改名會混淆大家
    confirmLeave: () => !isPlaying(phase.value) || !(isPlayer.value || isGm.value)
        || confirm({
            title: '確定要離開嗎？', confirmText: '離開', danger: true,
            message: isGm.value ? '離開後房主會轉給其他玩家，這一局你不能再回來主持。' : '遊戲進行中離開，你的角色會變成離線，其他人聽不到你的必說。',
        }),
})
const { roomCode, toast, needNickname, nicknameError, blocked } = entry

const { goNext, confirmAbort } = useSmHostActions(game, view)
// 進度列（SmStageBar）三種排法共用的資料與動作
const stage = computed(() => ({ view: view.value, isHost: roomState.isHost, myId: myId.value }))
const mobileRef = ref(null)
const stageOn = {
    ready: game.setReady, next: goNext, briefNext: game.briefNext, extend: game.extend, abort: confirmAbort,
    goVote: () => mobileRef.value?.showVote(true),
}

// ── 給子元件共用的資料 ────────────────────────────────────────────
// 角色名稱固定顏色：所有子元件的 SmText 共用同一份名稱索引（含別名）
provide(SM_NAMES, computed(() => buildNameIndex(view.value?.script)))
// 角色 → 扮演者暱稱：文字裡提到角色時補上誰演的
provide(SM_CAST, computed(() => buildCast(view.value, myId.value)))
// 線索卡要用的地點、幕次名稱
provide(SM_SCRIPT, computed(() => view.value?.script ?? null))
provide(SM_NOW, now)
// 推理板：線索卡的「釘到推理板」和「我的推理」共用同一份；觀戰者沒有
const board = useSmBoard(computed(() => (view.value?.me ? `sm-board:${roomState.roomId}:${view.value.gameNo}:${myId.value}` : '')))
provide(SM_BOARD, computed(() => (view.value?.me ? board : null)))

// ── 版面 ──────────────────────────────────────────────────────────
const isDesktop = useMediaQuery('(min-width: 1024px)')
// 頂列放得下所有按鈕
const wideHeader = useMediaQuery('(min-width: 640px)')
const desktopGame = computed(() => isDesktop.value && isPlaying(phase.value))
// 真相頁在電腦上加寬（開票四欄、時間線左右分、結算兩欄，見 SmReveal）
const desktopReveal = computed(() => isDesktop.value && phase.value === 'reveal')
const { tab, midTab, badges } = useSmTabs(view, myId, desktopGame)

const showGuide = ref(false)
const showNotes = ref(false)
const { showPrologue, markPrologueSeen } = useSmPrologue(view, () => roomState.roomId)
const hasPrologue = computed(() => phase.value !== 'lobby' && !!view.value?.script?.prologue?.length)

useSmRoomSound({ view, now, myId })

// 真相：從投票直接進來才從開票開始播；重新整理、中途加入直接看結算
const revealLive = ref(false)
watch(phase, (p, before) => { revealLive.value = p === 'reveal' && isPlaying(before) })
</script>
