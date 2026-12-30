<template>
    <div class="ng-pegboard ng-yellow fixed inset-0 flex flex-col overflow-hidden pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] font-text text-ink">
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />

        <!-- 輪到自己畫：整頁都給畫布，頂列換成畫圖用的 -->
        <DrawScreen v-if="drawingNow" class="pt-[env(safe-area-inset-top)]" :drawing="mine.drawing" :layout="layout" :hint="hint" :clue="mine.clue.value" :cell-id="mine.task.value.cell"
            :strips="mine.strips.value" :strip-base="STRIP_BASE" :done="Object.keys(view.authors)" :topic="mine.topic.value" :looking="mine.looking.value"
            :seconds-left="mine.secondsLeft.value" :left="mine.left.value" leave-label="離開房間" @submit="mine.submit" @leave="leave" />

        <template v-else>
            <RoomHeader class="bg-white!" :title="TITLE" :room-id="roomState.roomId" :progress="progress" :show-theme="false" @leave="leave" @invite="invite">
                <template #actions="{ btnClass }"><RoomSoundButton :btn-class="btnClass" :muted="isSfxMuted" @toggle="toggleSfxMute" /></template>
                <template #players="{ btnClass }">
                    <RoomPlayerPanel :players="roomState.players" :my-id="myId" :host-id="roomState.room?.host_player_id" :is-host="roomState.isHost"
                        :trigger-class="btnClass" :confirm-fn="confirm" @kick="id => game.kickPlayer(id)" @transfer-host="id => game.transferHost(id)" />
                </template>
            </RoomHeader>

            <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
                <span class="spinner mb-3.5"></span>
                <p class="text-base text-ink">{{ state.loadingText || '連線中…' }}</p>
            </div>
            <RoomBlocked v-else-if="blocked" :kicked="!!state.kicked" :message="blocked" @back="goLobby" />
            <RoomNicknameGate v-else-if="needNickname" :server-error="nicknameError" :title="TITLE" :room-id="roomCode" @submit="joinWithNickname" />

            <template v-else-if="roomState.room && view">
                <div v-if="phase === 'waiting'" class="min-h-0 flex-1 scroll-pb-32 overflow-y-auto">
                    <RoomLobby class="mx-auto min-h-full w-full max-w-3xl p-3 pb-0" :room-id="roomState.roomId" :players="roomState.players"
                        :my-id="myId" :host-id="view.hostId" :is-host="roomState.isHost" :min-players="MIN_PLAYERS" :max-players="roomState.room.max_players"
                        :can-join="canJoin" settings-title="玩法與題目" settings-note="由房主選" @invite="invite" @start="game.start" @join="game.upgradeFromSpectator">
                        <template #after-players><MyPhotos v-if="!roomState.isSpectator" /></template>
                        <template #settings>
                            <TopicPicker :options="view.options" :photos="state.photos" :is-host="roomState.isHost" :player-count="roomState.players.length"
                                @set-options="game.setOptions" @load-photos="game.loadPhotos" />
                        </template>
                    </RoomLobby>
                </div>
                <FinishedScreen v-else-if="phase === 'finished'" :view="view" :pictures="pictures" :is-host="roomState.isHost" @restart="game.restart" @card="playSfx('award')" />
                <NoteScreen v-else-if="view.writing" :key="view.writing.round" :writing="view.writing" :topic="pictures.topics.value[view.writing.image]"
                    :note="stillDrawing" :seconds-left="clock.secondsLeft.value" @send="game.note" />
                <WaitScreen v-else-if="phase === 'center' || phase === 'outer'" :view="view" :layout="layout" :my-id="myId" :note="stillDrawing" :seconds-left="clock.secondsLeft.value" />
                <component :is="STEPS[phase]" v-else-if="topic" :key="`${phase}-${view.imageIndex}`" :view="view" :layout="layout" :cells="pictures.cells" :topic="topic"
                    :my-id="myId" :ms-left="clock.msUntil(view.endsAt)" @lock="step => playSfx('lock', { step })" @vote="castVote">
                    <button v-if="roomState.isHost" type="button" class="ng-btn-bench" @click="game.skip">下一步<span class="tabular-nums" :aria-label="`剩 ${clock.secondsLeft.value} 秒`">{{ clock.secondsLeft.value }}</span></button>
                    <p v-else class="m-0 flex-none pr-1 font-display text-[28px] leading-none text-white tabular-nums">{{ clock.secondsLeft.value }}<span class="ml-1 text-base">秒</span></p>
                </component>
            </template>
        </template>

        <ConfirmDialog />
        <InviteDialog />
        <AppToast :toast="toast" />
    </div>
</template>

<script setup>
import { computed, watch, onMounted, onUnmounted } from 'vue'
import AppToast from '@/shared/components/AppToast.vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import InviteDialog from '@/shared/components/InviteDialog.vue'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import RoomBlocked from '@/shared/components/room/RoomBlocked.vue'
import RoomHeader from '@/shared/components/room/RoomHeader.vue'
import RoomLobby from '@/shared/components/room/RoomLobby.vue'
import RoomNicknameGate from '@/shared/components/room/RoomNicknameGate.vue'
import RoomSoundButton from '@/shared/components/room/RoomSoundButton.vue'
import { useConfirm, settleConfirm } from '@/shared/composables/useConfirm.js'
import { useRoomEntry } from '@/shared/composables/useRoomEntry.js'
import DrawScreen from '../components/draw/DrawScreen.vue'
import MyPhotos from '../components/lobby/MyPhotos.vue'
import TopicPicker from '../components/lobby/TopicPicker.vue'
import FinishedScreen from '../components/room/FinishedScreen.vue'
import NoteScreen from '../components/room/NoteScreen.vue'
import ResultScreen from '../components/room/ResultScreen.vue'
import RevealScreen from '../components/room/RevealScreen.vue'
import VoteScreen from '../components/room/VoteScreen.vue'
import WaitScreen from '../components/room/WaitScreen.vue'
import { useMissingPieces } from '../composables/useMissingPieces.js'
import { useNineGrid } from '../composables/useNineGrid.js'
import { useNineGridSfx } from '../composables/useNineGridSfx.js'
import { useNineGridTheme } from '../composables/useNineGridTheme.js'
import { useRoomClock } from '../composables/useRoomClock.js'
import { useRoomDrawing } from '../composables/useRoomDrawing.js'
import { TITLE, MIN_PLAYERS, STRIP_BASE } from '../data/constants.js'
import { layoutOf } from '../data/layouts.js'
import '../styles/nine-grid.css'

useNineGridTheme()
const STEPS = { reveal: RevealScreen, vote: VoteScreen, result: ResultScreen }

const game = useNineGrid()
const { state, roomState, pictures } = game
const view = computed(() => state.view)
const phase = computed(() => view.value?.phase ?? 'waiting')
const myId = computed(() => roomState.myPlayerId)
const topic = computed(() => pictures.topics.value[view.value?.imageIndex])
const layout = computed(() => layoutOf(view.value?.layout)) // 目前這張圖怎麼切
const hint = computed(() => {
    const h = mine.hint.value
    return h && { name: view.value.names[h.by] ?? '玩家', text: h.text }
})
const stillDrawing = computed(() => {
    const n = Object.keys(view.value.tasks).filter(id => !view.value.submitted.includes(id)).length
    return n ? `還有 ${n} 人在畫` : '準備下一輪'
})
const canJoin = computed(() => roomState.isSpectator && roomState.spectatorCanJoin)
const clock = useRoomClock(state)
const mine = useRoomDrawing({ game, myId, clock })
useMissingPieces(game)

const drawingNow = computed(() => mine.active.value && !state.loading && !!roomState.room)
const progress = computed(() => {
    if (['waiting', 'finished'].includes(phase.value)) return ''
    return phase.value === 'center' ? '每人先畫一張的正中央' : `第 ${view.value.imageIndex + 1} / ${view.value.imageCount} 張`
})

// ── 進房與離開 ──
const confirm = useConfirm()
const { roomCode, toast, needNickname, nicknameError, blocked, joinWithNickname, invite, goLobby, leave } = useRoomEntry(game, {
    lobbyRoute: 'nine-grid', roomRoute: 'nine-grid-room',
    confirmLeave() {
        if (['waiting', 'finished'].includes(phase.value) || !view.value?.playerIds.includes(myId.value)) return true
        return confirm({ title: '確定要離開嗎？', message: '遊戲會繼續，你還沒畫的部分會分給其他人，或是留白。', confirmText: '離開', danger: true })
    },
})
watch(() => state.kicked, () => settleConfirm(false))

// ── 音效 ──
const { playSfx, isSfxMuted, startSfx, stopSfx, toggleSfxMute } = useNineGridSfx()
const TICK_FROM = 5
watch(drawingNow, (now, before) => { if (now !== before) playSfx(now ? 'turn' : 'submit') })
watch(mine.secondsLeft, (s) => { if (drawingNow.value && !mine.looking.value && s > 0 && s <= TICK_FROM) playSfx('tick') })
watch(phase, (p) => { if (p === 'result') playSfx('award') })
function castVote(award, cell) {
    playSfx('vote')
    game.vote(award, cell)
}

onMounted(startSfx)
onUnmounted(stopSfx)
</script>
