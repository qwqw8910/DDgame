<template>
    <div class="page-wrapper page-wrapper--scrollable bg-canvas font-text text-ink">
        <ConnectionBanner :connected="roomState.connected" :active="!!state.room" />

        <RoomHeader class="sticky top-0" title="懂我再說" :room-id="roomState.roomId" :progress="headerProgress"
            @leave="leave" @invite="invite">
            <template #players="{ btnClass }">
                <RoomPlayerPanel :players="state.players" :my-id="state.myPlayerId"
                    :host-id="state.room?.host_player_id" :is-host="state.isHost" :trigger-class="btnClass" :confirm-fn="confirm"
                    @kick="id => kickPlayer(id)" @transfer-host="id => transferHost(id)" />
            </template>
        </RoomHeader>

        <!-- 載入中 -->
        <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
            <span class="spinner mb-3.5"></span>
            <p class="text-body text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出 / 無法加入 -->
        <RoomBlocked v-else-if="blocked" :kicked="!!state.kicked" :message="blocked" @back="goLobby" />

        <!-- 暱稱遮罩（直接點邀請連結進來、或暱稱被用走了） -->
        <RoomNicknameGate v-else-if="needNickname" title="懂我再說" :room-id="roomCode"
            :server-error="nicknameError" @submit="joinWithNickname" />

        <!-- 大廳 -->
        <main v-else-if="state.room?.status === 'waiting'" class="mx-auto flex w-full max-w-3xl flex-1 flex-col p-3">
            <RoomLobby class="flex-1" :room-id="roomState.roomId" :players="state.players" :my-id="state.myPlayerId"
                :host-id="state.room.host_player_id" :is-host="state.isHost"
                :min-players="MIN_PLAYERS" :max-players="state.room.max_players" ready-mode
                @invite="invite" @start="startGame" @ready="setReady" />
        </main>

        <!-- 遊戲主畫面 -->
        <main v-else-if="state.room" class="main-content main-content--room"
            :class="{ 'main-content--game': state.room.status === 'playing' }">
            <template v-if="state.room.status === 'playing'">
                <!-- 伺服器重啟後 gameState 遺失，顯示提示等待房主重新開始 -->
                <div v-if="!state.currentRound" class="game-section text-center py-12 px-4">
                    <div class="text-5xl mb-4">🔌</div>
                    <h2 class="section-title mb-2">伺服器已重啟</h2>
                    <p class="text-body text-[15px] mb-6">遊戲狀態已中斷，請房主點「重新開始」繼續玩！</p>
                    <button v-if="state.isHost" class="btn-primary" @click="restartGame">🔄 重新開始</button>
                    <p v-else class="section-hint mt-2">等待房主重新開始遊戲…</p>
                </div>

                <!-- 選主題 -->
                <TopicSection v-if="state.currentRound?.status === 'selecting_topic'" :topics="state.topics"
                    :is-subject="state.isSubject" :players="state.players"
                    :subject-id="state.currentRound.subject_player_id" @select-topic="selectTopic" />

                <!-- 預覽題目（被猜者換題） -->
                <PreviewSection v-else-if="state.currentRound?.status === 'previewing_question'"
                    :question="state.previewQuestion" :is-subject="state.isSubject" :players="state.players"
                    :subject-id="state.currentRound.subject_player_id" :swap-count="state.previewSwapCount"
                    :swap-limit="state.previewSwapLimit" @swap="swapPreview" @confirm="confirmPreview" />

                <!-- 選答案 -->
                <AnswerSection v-else-if="state.currentRound?.status === 'selecting_answer'"
                    :question="state.currentQuestion" :is-subject="state.isSubject"
                    :has-submitted-answer="state.hasSubmittedAnswer" :submitted-answer="submittedAnswerLocal"
                    :players="state.players" :subject-id="state.currentRound.subject_player_id"
                    :topic-name="state.currentRound.topic_name" @submit-answer="handleSubmitAnswer" />

                <!-- 猜測 -->
                <GuessSection v-else-if="state.currentRound?.status === 'guessing'" :question="state.currentQuestion"
                    :is-subject="state.isSubject" :has-submitted-guess="state.hasSubmittedGuess"
                    :my-guess="state.myCurrentGuess" :players="state.players" :my-id="state.myPlayerId"
                    :subject-id="state.currentRound.subject_player_id" :topic-name="state.currentRound.topic_name"
                    :guess-submitted="state.guessSubmitted" :guess-total="state.guessTotal"
                    :guess-submitted-ids="state.guessSubmittedIds" @submit-guess="submitGuess" />

                <!-- 揭曉 -->
                <RevealSection v-else-if="state.currentRound?.status === 'revealing'" :question="state.currentQuestion"
                    :correct-answer="state.currentRound.subject_answer" :guesses="state.guesses"
                    :players="state.players" :subject-id="state.currentRound.subject_player_id"
                    :topic-name="state.currentRound.topic_name" :is-host="state.isHost"
                    :already-animated="revealAnimDone" @next-round="nextRound" @end-game="endGame"
                    @animation-done="revealAnimDone = true" />
            </template>

            <!-- 遊戲結束 -->
            <FinishedSection v-else-if="state.room.status === 'finished'" :players="state.players"
                :is-host="state.isHost" @restart="restartGame" />

            <!-- 浮動 Emoji 反應 -->
            <div class="reaction-container" aria-hidden="true">
                <TransitionGroup name="float">
                    <div v-for="r in state.floatingReactions" :key="r.id" class="floating-reaction"
                        :style="{ left: `${10 + Math.random() * 70}%` }">
                        <div>{{ r.emoji }}</div>
                        <div class="reaction-name">{{ r.nickname }}</div>
                    </div>
                </TransitionGroup>
            </div>

            <!-- Emoji 反應按鈕列 -->
            <div v-if="state.room?.status === 'playing'" class="reaction-bar">
                <button v-for="e in ['🎉', '😱', '😅', '🔥']" :key="e" class="reaction-btn" @click="sendReaction(e)">
                    {{ e }}
                </button>
            </div>
        </main>

        <ConfirmDialog />
        <InviteDialog />
        <AppToast :toast="toast" />
    </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useKnowMe } from '../composables/useKnowMe.js'
import { confetti } from '../data/confetti.js'
import TopicSection from '../components/TopicSection.vue'
import AnswerSection from '../components/AnswerSection.vue'
import GuessSection from '../components/GuessSection.vue'
import RevealSection from '../components/RevealSection.vue'
import FinishedSection from '../components/FinishedSection.vue'
import PreviewSection from '../components/PreviewSection.vue'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import RoomHeader from '@/shared/components/room/RoomHeader.vue'
import RoomLobby from '@/shared/components/room/RoomLobby.vue'
import RoomNicknameGate from '@/shared/components/room/RoomNicknameGate.vue'
import RoomBlocked from '@/shared/components/room/RoomBlocked.vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import InviteDialog from '@/shared/components/InviteDialog.vue'
import AppToast from '@/shared/components/AppToast.vue'
import { useConfirm } from '@/shared/composables/useConfirm.js'
import { useRoomEntry } from '@/shared/composables/useRoomEntry.js'

// 伺服器 start_game 的下限
const MIN_PLAYERS = 2

const confirm = useConfirm()
const submittedAnswerLocal = ref(null)
const revealAnimDone = ref(false)

const game = useKnowMe({
    onJoined() { revealAnimDone.value = false },
    onRoundRevealed({ currentRound, guesses }) {
        revealAnimDone.value = false
        submittedAnswerLocal.value = null
        if (currentRound.subject_player_id === state.myPlayerId) return
        if (guesses.find(g => g.player_id === state.myPlayerId)?.is_correct) confetti()
    },
    onAnswerAccepted(answer) {
        submittedAnswerLocal.value = answer
        showToast('答案已送出', 'success')
    },
})
const {
    state, roomState, setReady, startGame, selectTopic, submitAnswer, submitGuess, nextRound, endGame, restartGame,
    kickPlayer, transferHost, sendReaction, swapPreview, confirmPreview,
} = game

const {
    roomCode, toast, showToast, needNickname, nicknameError, blocked, joinWithNickname, invite, goLobby, leave,
} = useRoomEntry(game, {
    lobbyRoute: 'home', roomRoute: 'room', maxFromUrl: true,
    confirmLeave: () => state.room?.status !== 'playing'
        || confirm({ title: '確定要離開房間嗎？', message: '遊戲還在進行中。', confirmText: '離開', danger: true }),
})

// 首次連線時還不在房內，不算「重新連線」
watch(() => roomState.connected, (on) => {
    if (on && roomState.inRoom) showToast('已重新連線', 'success', 2500)
})

const headerProgress = computed(() => (state.room?.status === 'playing' && state.currentRound
    ? `第 ${state.currentRound.round_number} 回合` : ''))

function handleSubmitAnswer(letter) {
    if (state.hasSubmittedAnswer) return
    submittedAnswerLocal.value = letter
    submitAnswer(letter)
}
</script>
