<template>
    <div class="page-wrapper page-wrapper--scrollable cs-room-page cs-scope cs-bg" :class="{ 'cs-banner-active': phaseFlash.show }">
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />
        <a href="#cs-main-content" class="skip-link">跳到主要內容</a>

        <CsRoomHeader :room-state="roomState" :max-players="maxPlayers" :in-game="isGamePhase" @home="entry.goHome"
            @kick="handleKick" @transfer-host="handleTransferHost" @guide="showGuide = true"
            @invite="invite" @restart="asking = 'restart'" @exit="asking = 'exit'" />

        <!-- Loading -->
        <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
            <div class="loading-icon">🔡</div>
            <span class="spinner mb-3.5"></span>
            <p class="text-body text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出：可回大廳改暱稱後重新加入 -->
        <div v-else-if="state.kicked" class="overlay">
            <div class="overlay-card text-center">
                <div class="section-header" style="margin-bottom:12px">
                    <div class="section-icon">🚪</div>
                    <h2 class="neon-heading" style="font-size:20px">你已離開房間</h2>
                    <p class="section-subtitle">{{ state.kicked }}</p>
                </div>
                <button class="btn-primary" @click="entry.goLobby">回到入口</button>
            </div>
        </div>

        <CsNicknameOverlay v-else-if="needNickname" @submit="entry.joinWithNickname" />

        <!-- 遊戲主畫面 -->
        <main v-else-if="roomState.room" id="cs-main-content" class="main-content main-content--room"
            :class="{ 'main-content--game': isGamePhase, 'main-content--lobby': !isGamePhase }">

            <CsWaitingPanel v-if="state.status === 'waiting'" :room-id="roomState.roomId" :players="playersWithRoles"
                :my-player-id="roomState.myPlayerId" :host-id="roomState.room.host_player_id"
                :is-host="roomState.isHost" :min-players="MIN_PLAYERS_REQUIRED"
                :max-players="maxPlayers" @invite="invite" @start="handleStart" />

            <CsGameBoard v-else-if="isGamePhase" :game="game" :phase="phase" :inputs="inputs" :hints="hints"
                @next="handleNextTurn" />

            <CsRoomDialogs v-model:asking="asking" :pool-exhausted="state.poolExhausted" :is-host="roomState.isHost"
                @decide-pool="game.decidePool" @exit="entry.leave" @restart="handleRestart" />

            <CsFinishPanel v-if="state.status === 'finished'" :turn-history="turnHistory"
                :correct-count="correctTurnCount" :players="playersWithRoles" :is-host="roomState.isHost"
                :theme="selectedTheme" :theme-list="themeList" @set-theme="handleSetTheme" @continue="handleContinue"
                @end="game.endGame" />
        </main>

        <!-- 錯誤提示 -->
        <div v-if="state.error" style="position:fixed;bottom:80px;left:50%;transform:translateX(-50%);
                   background:rgba(244,63,94,0.15);border:1px solid rgba(244,63,94,0.3);
                   color:#FDA4AF;padding:10px 20px;border-radius:10px;font-size:14px;z-index:100">
            {{ state.error }}
        </div>

        <AppToast :toast="toast" />
        <InviteDialog />

        <CsPhaseBanner :flash="phaseFlash" />
        <CsResultOverlay :card="resultCard" />

        <!-- 答錯紅暈 / 答對彩帶 / 結算彩帶 -->
        <div v-if="vignetteKey" :key="vignetteKey" class="cs-vignette" aria-hidden="true"></div>
        <CsConfetti v-if="confettiKey" :key="confettiKey" />
        <CsConfetti v-if="state.status === 'finished'" key="finished" :count="110" />

        <CharacterStormGuideModal v-model="showGuide" />

        <p class="sr-live" aria-live="polite">{{ liveStatusText }}</p>
    </div>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import AppToast from '@/shared/components/AppToast.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import InviteDialog from '@/shared/components/InviteDialog.vue'
import { useGameGuide } from '@/shared/composables/useGameGuide.js'
import { openInvite } from '@/shared/composables/useInvite.js'
import { useToast } from '@/shared/composables/useToast.js'
import CharacterStormGuideModal from '../components/CharacterStormGuideModal.vue'
import CsConfetti from '../components/CsConfetti.vue'
import CsFinishPanel from '../components/CsFinishPanel.vue'
import CsGameBoard from '../components/CsGameBoard.vue'
import CsNicknameOverlay from '../components/CsNicknameOverlay.vue'
import CsPhaseBanner from '../components/CsPhaseBanner.vue'
import CsResultOverlay from '../components/CsResultOverlay.vue'
import CsRoomDialogs from '../components/CsRoomDialogs.vue'
import CsRoomHeader from '../components/CsRoomHeader.vue'
import CsWaitingPanel from '../components/CsWaitingPanel.vue'
import { useCharacterStorm } from '../composables/useCharacterStorm.js'
import { useCharacterStormSfx } from '../composables/useCharacterStormSfx.js'
import { useCsEffects } from '../composables/useCsEffects.js'
import { useCsEntry } from '../composables/useCsEntry.js'
import { useCsHints } from '../composables/useCsHints.js'
import { useCsInputs } from '../composables/useCsInputs.js'
import { useCsPhase } from '../composables/useCsPhase.js'
import { useCsSoundCues } from '../composables/useCsSoundCues.js'
import { useCsTurnHistory } from '../composables/useCsTurnHistory.js'
import { phaseDesc } from '../data/phases.js'
import { fetchThemes, THEME_ALL } from '../data/themes.js'
import '../styles/cs-layout.css'
import '../styles/character-storm.css'

const MIN_PLAYERS_REQUIRED = 2

const game = useCharacterStorm()
const { state, roomState, playersWithRoles } = game
const sfx = useCharacterStormSfx()
const phase = useCsPhase(game)
const { isGamePhase, maxPlayers, currentGuesserName, liveStatusText } = phase
const inputs = useCsInputs({ game, phase, sfx })
const hints = useCsHints(game)
const { resultCard, confettiKey, vignetteKey, phaseFlash } = useCsEffects({ game, sfx, describePhase })
const { turnHistory, correctTurnCount } = useCsTurnHistory(game, phase)
useCsSoundCues(game, phase, sfx, hints)
const entry = useCsEntry(game)
const { needNickname } = entry

const { show: showGuide, autoOpen: autoOpenGuide } = useGameGuide('cs-guide-seen')
const { toast, showToast } = useToast()
const asking = ref('') // 確認視窗：'' | 'exit' | 'restart'

// 轉場橫幅的說明依自己的角色客製
function describePhase(status) {
    if (status === 'round1' || status === 'round2') {
        return state.isGuesser
            ? '你是猜題者！等隊友出牌'
            : `猜題者是「${currentGuesserName.value}」・你最多 ${inputs.maxHintChars.value} 字`
    }
    if (status === 'finished' && turnHistory.value.length) {
        return `本局答對 ${correctTurnCount.value} / ${turnHistory.value.length} 題`
    }
    return phaseDesc(status)
}

// ── 主題：選單跟隨房間目前設定（建房時選的主題 / 房主切換）────────
const themeList = ref([])
const selectedTheme = ref(THEME_ALL)
watch(() => state.themePreference, (pref) => { selectedTheme.value = pref }, { immediate: true })

function handleSetTheme(id) {
    selectedTheme.value = id
    game.setTheme(id)
}

// ── 操作 ──────────────────────────────────────────────────────────
function handleStart() {
    sfx.playSfx('click')
    game.startGame()
}
function handleNextTurn() {
    sfx.playSfx('click')
    inputs.resetInputs()
    game.nextTurn()
}
function handleContinue() {
    inputs.resetInputs()
    game.continueGame()
}
function handleRestart() {
    inputs.resetInputs()
    game.resetToLobby()
}
const invite = () => openInvite({ link: game.inviteLink(), code: roomState.roomId })
function handleKick(playerId, nickname) {
    game.kickPlayer(playerId)
    showToast(`已踢出 ${nickname}`, 'info')
}
function handleTransferHost(playerId, nickname) {
    game.transferHost(playerId)
    showToast(`房主已移交給 ${nickname}`, 'success')
}

onMounted(async () => {
    sfx.startSfx()
    autoOpenGuide()
    themeList.value = await fetchThemes()
})
// 不強制斷線（讓重連機制生效），頁面 push 回大廳時才斷
onUnmounted(() => sfx.stopSfx())
</script>
