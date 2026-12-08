<template>
    <div class="sw-scope relative flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas font-text text-ink pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />

        <RoomHeader title="同詞相遇" :room-id="roomState.roomId" :progress="headerProgress"
            @leave="goHome" @invite="handleCopyLink">
            <template #actions="{ btnClass }">
                <SwSoundButton :btn-class="btnClass" />
            </template>
            <template #players="{ btnClass }">
                <RoomPlayerPanel :players="roomState.players" :my-id="roomState.myPlayerId"
                    :host-id="roomState.room?.host_player_id" :is-host="roomState.isHost" :trigger-class="btnClass"
                    @kick="id => kickPlayer(id)" @transfer-host="id => transferHost(id)" />
            </template>
        </RoomHeader>

        <!-- 載入中 -->
        <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
            <span class="spinner mb-3.5"></span>
            <p class="text-ink-muted text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出 / 無法加入 -->
        <RoomBlocked v-else-if="state.kicked || (state.error && !roomState.room && !nicknameTaken)" :kicked="!!state.kicked"
            :message="state.kicked || state.error" @back="goLobby" />

        <!-- 暱稱遮罩 -->
        <RoomNicknameGate v-else-if="showNicknameOverlay || nicknameTaken" :server-error="nicknameTaken ? state.error : ''" title="同詞相遇" :room-id="(route.query.id || '').toUpperCase()"
            @submit="joinWithNickname" />

        <main v-else-if="roomState.room && view" class="relative z-10 mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-3 overflow-y-auto p-3">
            <RoomSpectatorBar v-if="!isParticipant && phase !== 'waiting'"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin" @join="upgradeFromSpectator" />

            <!-- ═════════ 大廳 ═════════ -->
            <RoomLobby v-if="phase === 'waiting'" class="flex-1" :room-id="roomState.roomId" :players="roomState.players"
                :my-id="myId" :host-id="view.hostId" :is-host="roomState.isHost"
                :min-players="MIN_PLAYERS" :max-players="roomState.room.max_players"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin"
                @invite="handleCopyLink" @start="start" @join="upgradeFromSpectator">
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
                </div>
            </template>
        </main>

        <ConfirmDialog />

        <Transition name="toast">
            <div v-if="toast.show" :class="['toast', 'show', toast.type]">{{ toast.msg }}</div>
        </Transition>
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSameWord } from '../composables/useSameWord.js'
import { getSavedNickname, saveNickname } from '@/shared/data/identity.js'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import RoomHeader from '@/shared/components/room/RoomHeader.vue'
import RoomLobby from '@/shared/components/room/RoomLobby.vue'
import RoomNicknameGate from '@/shared/components/room/RoomNicknameGate.vue'
import RoomBlocked from '@/shared/components/room/RoomBlocked.vue'
import RoomSpectatorBar from '@/shared/components/room/RoomSpectatorBar.vue'
import SwLobbySettings from '../components/SwLobbySettings.vue'
import SwPromptPhase from '../components/SwPromptPhase.vue'
import SwRelayPhase from '../components/SwRelayPhase.vue'
import SwResultBoard from '../components/SwResultBoard.vue'
import SwRelayResult from '../components/SwRelayResult.vue'
import SwRoundHistory from '../components/SwRoundHistory.vue'
import SwSoundButton from '../components/SwSoundButton.vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import { useConfirm } from '@/shared/composables/useConfirm.js'
import { useSameWordSfx } from '../composables/useSameWordSfx.js'
import { preloadBadges, roundLabel, MIN_PLAYERS, DEFAULT_OPTIONS } from '../data/constants.js'
import { primaryBtn } from '../data/ui.js'

const route = useRoute()
const router = useRouter()

const {
    state, roomState, connect,
    setOptions, start, submit, react, nextRound, finishNow, restart,
    submitSegment, vote, endVoting,
    clearError, clearNotice, disconnect, copyInviteLink,
    kickPlayer, transferHost, leaveRoom, upgradeFromSpectator,
} = useSameWord()

// ── Toast ─────────────────────────────────────────────────────────
const toast = ref({ show: false, msg: '', type: '' })
let _toastTimer = null
function showToast(msg, type = '', duration = 3000) {
    toast.value = { show: true, msg, type }
    clearTimeout(_toastTimer)
    _toastTimer = setTimeout(() => { toast.value.show = false }, duration)
}
watch(() => state.notice, (m) => { if (m) { showToast(m, 'info'); clearNotice() } })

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

// ── 視圖衍生資料 ──────────────────────────────────────────────────
const view = computed(() => state.view)
const phase = computed(() => view.value?.phase ?? 'waiting')
const myId = computed(() => roomState.myPlayerId)
const names = computed(() => view.value?.names ?? {})
const opts = computed(() => view.value?.options ?? DEFAULT_OPTIONS)
const isParticipant = computed(() => !!view.value?.activeIds?.includes(myId.value) && !view.value.leftIds.includes(myId.value))
const participants = computed(() => (view.value?.activeIds ?? []).filter(id => !view.value.leftIds.includes(id)))
// 書寫／接句時的輸入錯誤顯示在輸入框下方，不跳 toast；輸入內容改變時由元件清掉
const inlineError = ref('')
const INLINE_CODES = ['WORD_USED', 'BAD_WORD', 'TIME_UP', 'BAD_SEGMENT', 'NOT_YOUR_TURN']
watch(() => state.error, (m) => {
    if (!m || !roomState.room) return
    const typing = phase.value === 'writing' || (phase.value === 'relay' && view.value?.relay?.writerId === myId.value)
    if (INLINE_CODES.includes(state.errorCode) && typing) inlineError.value = m
    else showToast(m, 'error')
    clearError()
})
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
const { playSfx, startSfx, stopSfx } = useSameWordSfx()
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

// ── 確認對話框 ────────────────────────────────────────────────────
const confirm = useConfirm()
const PLAYING = ['writing', 'revealed', 'relay', 'voting']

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

async function handleCopyLink() {
    if (await copyInviteLink()) showToast('邀請連結已複製', 'success')
    else showToast(`無法自動複製，請告訴朋友房號 ${roomState.roomId}`, 'error', 5000)
}

// ── 離開 ──────────────────────────────────────────────────────────
function goLobby() {
    disconnect()
    router.push({ name: 'same-word' })
}
async function goHome() {
    if (PLAYING.includes(phase.value) && isParticipant.value && !await confirm({
        title: '確定要離開嗎？',
        message: '遊戲進行中離開，這一局你會被排除。',
        confirmText: '離開',
        danger: true,
    })) return
    await leaveRoom()
    goLobby()
}

// ── 初始化 ────────────────────────────────────────────────────────
onMounted(() => {
    preloadBadges()
    startSfx()

    const roomId = (route.query.id || '').toUpperCase()
    const nickname = route.query.nickname?.trim() || getSavedNickname()
    const isCreating = route.query.create === '1'
    const max = parseInt(route.query.max) || 8

    if (!roomId) { router.push({ name: 'same-word' }); return }
    if (!nickname) {
        showNicknameOverlay.value = true
        return
    }
    // 建立房間後立刻把 create=1 從網址移除，避免 F5 重整時重建
    if (isCreating) router.replace({ name: 'same-word-room', query: { id: roomId, nickname } })
    connect(roomId, nickname, isCreating, max)
})

onUnmounted(() => {
    clearTimeout(_toastTimer)
    stopSfx()
    disconnect() // 瀏覽器返回鍵離開頁面時也要斷線，避免留下幽靈在線玩家
})
</script>
