<template>
    <div class="sw-scope relative flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas font-text text-ink pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />

        <RoomHeader title="同詞相遇" :room-id="roomState.roomId" :progress="headerProgress"
            @leave="leave" @invite="invite">
            <template #actions="{ btnClass }">
                <RoomSoundButton :btn-class="btnClass" :muted="isSfxMuted" @toggle="toggleSfxMute" />
            </template>
            <template #players="{ btnClass }">
                <RoomPlayerPanel :players="roomState.players" :my-id="roomState.myPlayerId"
                    :host-id="roomState.room?.host_player_id" :is-host="roomState.isHost" :trigger-class="btnClass" :confirm-fn="confirm"
                    @kick="id => kickPlayer(id)" @transfer-host="id => transferHost(id)" />
            </template>
        </RoomHeader>

        <!-- 載入中 -->
        <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
            <span class="spinner mb-3.5"></span>
            <p class="text-ink-muted text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出 / 無法加入 -->
        <RoomBlocked v-else-if="blocked" :kicked="!!state.kicked" :message="blocked" @back="goLobby" />

        <!-- 暱稱遮罩 -->
        <RoomNicknameGate v-else-if="needNickname" :server-error="nicknameError"
            title="同詞相遇" :room-id="roomCode" @submit="joinWithNickname" />

        <main v-else-if="roomState.room && view" class="relative z-10 mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-3 overflow-y-auto p-3">
            <RoomSpectatorBar v-if="!isParticipant && phase !== 'waiting'"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin" @join="upgradeFromSpectator" />

            <!-- ═════════ 大廳 ═════════ -->
            <RoomLobby v-if="phase === 'waiting'" class="flex-1" :room-id="roomState.roomId" :players="roomState.players"
                :my-id="myId" :host-id="view.hostId" :is-host="roomState.isHost"
                :min-players="MIN_PLAYERS" :max-players="roomState.room.max_players"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin"
                @invite="invite" @start="start" @join="upgradeFromSpectator">
                <template #settings>
                    <SwLobbySettings :opts="opts" :is-host="roomState.isHost" :player-count="roomState.players.length"
                        @set-options="setOptions" />
                </template>
            </RoomLobby>

            <!-- ═════════ 接句 ═════════ -->
            <SwRelayPhase v-else-if="(phase === 'relay' || phase === 'voting') && view.relay" :phase="phase" :relay="view.relay"
                :names="names" :my-id="myId" :participants="participants" :is-participant="isParticipant"
                :is-host="roomState.isHost" :turn-seconds="opts.turnSeconds" :online="view.online" :server-error="inlineError"
                @submit="submitSegment" @vote="vote" @end="endVoting" @finish="confirmFinish" @clear-error="inlineError = ''" />

            <!-- ═════════ 書寫＋揭曉 ═════════ -->
            <SwPromptPhase v-else-if="phase === 'writing' || phase === 'revealed'" :view="view" :names="names" :my-id="myId"
                :participants="participants" :is-participant="isParticipant" :is-host="roomState.isHost" :server-error="inlineError"
                @submit="submit" @react="react" @next-round="nextRound" @finish="confirmFinish" @clear-error="inlineError = ''" />

            <!-- ═════════ 結算 ═════════ -->
            <template v-else-if="phase === 'finished' && view.result">
                <SwRelayResult v-if="view.result.mode === 'relay'" :result="view.result" :names="names" />
                <template v-else>
                    <SwResultBoard :result="view.result" :names="names" :my-id="myId" />
                    <SwRoundHistory :rounds="view.rounds" :names="names" :my-id="myId" />
                </template>
                <div class="flex flex-wrap items-center justify-center gap-2 pb-2">
                    <button v-if="roomState.isHost" type="button" :class="primaryBtn" @click="restart">回大廳再玩一局</button>
                    <p v-else class="m-0 text-base text-ink-muted">等房主回大廳…</p>
                    <SwitchGameButton :class="secondaryBtn" />
                </div>
            </template>
        </main>

        <ConfirmDialog />
        <InviteDialog />

        <AppToast :toast="toast" />
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useSameWord } from '../composables/useSameWord.js'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import RoomHeader from '@/shared/components/room/RoomHeader.vue'
import RoomLobby from '@/shared/components/room/RoomLobby.vue'
import SwitchGameButton from '@/shared/components/room/SwitchGameButton.vue'
import RoomNicknameGate from '@/shared/components/room/RoomNicknameGate.vue'
import RoomBlocked from '@/shared/components/room/RoomBlocked.vue'
import RoomSpectatorBar from '@/shared/components/room/RoomSpectatorBar.vue'
import RoomSoundButton from '@/shared/components/room/RoomSoundButton.vue'
import SwLobbySettings from '../components/SwLobbySettings.vue'
import SwPromptPhase from '../components/SwPromptPhase.vue'
import SwRelayPhase from '../components/SwRelayPhase.vue'
import SwResultBoard from '../components/SwResultBoard.vue'
import SwRelayResult from '../components/SwRelayResult.vue'
import SwRoundHistory from '../components/SwRoundHistory.vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import InviteDialog from '@/shared/components/InviteDialog.vue'
import { useConfirm, settleConfirm } from '@/shared/composables/useConfirm.js'
import { useSameWordSfx } from '../composables/useSameWordSfx.js'
import { preloadBadges, roundLabel, MIN_PLAYERS, DEFAULT_OPTIONS } from '../data/constants.js'
import { primaryBtn, secondaryBtn } from '../data/ui.js'
import AppToast from '@/shared/components/AppToast.vue'
import { useRoomEntry } from '@/shared/composables/useRoomEntry.js'

const game = useSameWord()
const {
    state, roomState,
    setOptions, start, submit, react, nextRound, finishNow, restart,
    submitSegment, vote, endVoting,
    kickPlayer, transferHost, upgradeFromSpectator,
} = game

// ── 視圖衍生資料 ──────────────────────────────────────────────────
const view = computed(() => state.view)
const phase = computed(() => view.value?.phase ?? 'waiting')
const myId = computed(() => roomState.myPlayerId)
const names = computed(() => view.value?.names ?? {})
const opts = computed(() => view.value?.options ?? DEFAULT_OPTIONS)
const isParticipant = computed(() => !!view.value?.activeIds?.includes(myId.value) && !view.value.leftIds.includes(myId.value))
const participants = computed(() => (view.value?.activeIds ?? []).filter(id => !view.value.leftIds.includes(id)))

// ── 進房、離開、錯誤顯示 ──────────────────────────────────────────
const confirm = useConfirm()
const PLAYING = ['writing', 'revealed', 'relay', 'voting']
// 書寫／接句時的輸入錯誤顯示在輸入框下方，不跳 toast；輸入內容改變時由元件清掉
const inlineError = ref('')
const INLINE_CODES = ['WORD_USED', 'BAD_WORD', 'TIME_UP', 'BAD_SEGMENT', 'NOT_YOUR_TURN']
const { roomCode, toast, needNickname, nicknameError, blocked, joinWithNickname, invite, goLobby, leave } = useRoomEntry(game, {
    lobbyRoute: 'same-word', roomRoute: 'same-word-room', maxFromUrl: true,
    confirmLeave() {
        if (!PLAYING.includes(phase.value) || !isParticipant.value) return true
        return confirm({
            title: '確定要離開嗎？',
            message: '遊戲進行中離開，這一局你會被排除。',
            confirmText: '離開',
            danger: true,
        })
    },
    onError(code, message) {
        const typing = phase.value === 'writing' || (phase.value === 'relay' && view.value?.relay?.writerId === myId.value)
        if (!typing || !INLINE_CODES.includes(code)) return false
        inlineError.value = message
        return true
    },
})
// 被踢出後，還開著的確認視窗已不成立
watch(() => state.kicked, () => settleConfirm(false))
// 換階段或換輪時錯誤就過期了
// 多來源陣列逐項比對（view 每次推送都換新物件，不能用 () => [...]）
watch([phase, () => view.value?.round, () => view.value?.relay?.done], () => { inlineError.value = '' })

// 頂列只在遊戲進行中顯示進度
const headerProgress = computed(() => {
    const r = view.value?.relay
    if (phase.value === 'relay' && r) return `接句 ${Math.min(r.done + 1, r.total)} / ${r.total}`
    if (phase.value === 'voting') return '揭曉投票'
    return view.value?.round && ['writing', 'revealed'].includes(phase.value) ? roundLabel(view.value) : ''
})

// ── 音效：伺服器確認收下我的詞／段落時 ────────────────────────────
const { playSfx, startSfx, stopSfx, isSfxMuted, toggleSfxMute } = useSameWordSfx()
watch(view, (v, old) => {
    if (!v || !old) return
    const me = myId.value
    if (old.phase === 'writing') {
        // 最後一個送出的人會直接收到揭曉畫面，詞要從揭曉結果拿
        const word = v.phase === 'writing' ? v.myWord : v.rounds[v.rounds.length - 1]?.words[me]
        if (word && word !== old.myWord) playSfx('submit')
    } else if (old.phase === 'relay' && old.relay?.writerId === me && v.relay?.done > old.relay.done) {
        if (!v.relay.turns[old.relay.done]?.timeout) playSfx('submit')
    }
})

async function confirmFinish() {
    const relay = phase.value === 'relay'
    const ok = await confirm({
        title: relay ? '要提前結束嗎？' : '要提前結算這一局嗎？',
        message: relay ? '會直接揭曉目前接到的部分。' : '這一局會到此為止，直接看結算。',
        confirmText: relay ? '提前結束' : '提前結算',
        danger: true,
    })
    // 回答前局面可能已經結束
    if (ok && PLAYING.includes(phase.value)) finishNow()
}

onMounted(() => {
    preloadBadges()
    startSfx()
})
onUnmounted(stopSfx)
</script>
