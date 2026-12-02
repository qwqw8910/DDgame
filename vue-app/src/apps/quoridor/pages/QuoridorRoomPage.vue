<template>
    <div class="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas font-text text-ink pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />

        <RoomHeader title="步步為營" :room-id="roomState.roomId" :progress="headerProgress"
            @leave="goHome" @invite="handleCopyLink">
            <template #actions="{ btnClass }">
                <QdSoundButton :btn-class="btnClass" />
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
            <p class="text-body text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出 / 無法加入 -->
        <RoomBlocked v-else-if="state.kicked || (state.error && !roomState.room && !nicknameTaken)" :kicked="!!state.kicked"
            :message="state.kicked || state.error" @back="goLobby" />

        <!-- 暱稱遮罩 -->
        <RoomNicknameGate v-else-if="showNicknameOverlay || nicknameTaken" :server-error="nicknameTaken ? state.error : ''"
            title="步步為營" :room-id="(route.query.id || '').toUpperCase()" @submit="joinWithNickname" />

        <main v-else-if="roomState.room && view" class="relative z-10 mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-3 overflow-y-auto p-3">
            <RoomSpectatorBar v-if="!isPlayer && phase !== 'waiting'"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin" @join="upgradeFromSpectator" />

            <!-- ═════════ 大廳 ═════════ -->
            <RoomLobby v-if="phase === 'waiting'" class="flex-1" :room-id="roomState.roomId" :players="roomState.players"
                :my-id="myId" :host-id="view.hostId" :is-host="roomState.isHost"
                :min-players="opts.players" :max-players="opts.players"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin"
                @invite="handleCopyLink" @start="start" @join="upgradeFromSpectator">
                <template #settings>
                    <p class="m-0 text-lg text-ink">經典模式 · 2 人</p>
                    <p class="m-0 mt-2 text-base leading-relaxed text-ink-muted">
                        先走到對面底線的人獲勝，每人 {{ WALLS_PER_PLAYER }} 片擋板。先手每局輪流交換。
                    </p>
                </template>
            </RoomLobby>

            <!-- ═════════ 對局／結算 ═════════ -->
            <template v-else>
                <div class="grid grid-cols-2 gap-3 max-sm:gap-2">
                    <QdPlayerCard v-for="seat in seats" :key="seat" :seat="seat" :name="nameOfSeat(seat)"
                        :initial="initials[seat]" :walls-left="view.wallsLeft[seat]" :goal="view.goals[seat]"
                        :dist="view.dist[seat]" :show-dist="showDist"
                        :active="phase === 'playing' && view.turn === seat" :is-me="view.mySeat === seat"
                        :online="isOnlineSeat(seat)" :out="view.active[seat] === false" :outcome="outcomeOfSeat(seat)" />
                </div>

                <p class="m-0 text-center text-lg text-ink" role="status" aria-live="polite">{{ statusText }}</p>

                <!-- 動作切換：只有輪到我時才出現 -->
                <div v-if="canMove" class="flex flex-wrap items-center justify-center gap-2">
                    <div role="group" aria-label="動作" class="inline-flex rounded-full bg-fill p-1">
                        <button type="button" :class="segClass(mode === 'move')" :aria-pressed="mode === 'move'" @click="mode = 'move'">
                            走子
                        </button>
                        <button type="button" :class="segClass(mode === 'wall')" :aria-pressed="mode === 'wall'"
                            :disabled="myWalls <= 0" @click="mode = 'wall'">
                            放擋板（剩 {{ myWalls }}）
                        </button>
                    </div>
                    <button v-if="mode === 'wall'" type="button" :class="secondaryBtn" @click="orient = orient === 'h' ? 'v' : 'h'">
                        {{ orient === 'h' ? '橫放' : '直放' }}（R 旋轉）
                    </button>
                </div>

                <QdBoard :key="view.startSeq" v-model:mode="mode" v-model:orient="orient"
                    :pawns="view.pawns" :h-walls="view.hWalls" :v-walls="view.vWalls" :goals="view.goals"
                    :active="view.active" :walls-left="view.wallsLeft" :legal-moves="view.legalMoves" :last="view.last"
                    :my-seat="view.mySeat" :can-move="canMove" :initials="initials" :denied="denied"
                    @move="onMove" @wall="onWall" @deny="onDeny" />

                <p v-if="canMove && mode === 'wall'" class="m-0 text-center text-base text-ink-faint">
                    手機：點一下預覽，再點同一處確認；電腦：移動滑鼠、點擊放置。
                </p>

                <!-- 結算 -->
                <section v-if="phase === 'finished'" class="rounded-tile bg-raised p-5 text-center shadow-(--shadow-tile)"
                    aria-labelledby="qd-result-title">
                    <h2 id="qd-result-title" class="m-0 font-display text-3xl font-normal text-ink">{{ resultTitle }}</h2>
                    <p class="m-0 mt-2 text-base text-ink-muted">{{ resultDetail }}</p>
                    <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
                        <button v-if="isPlayer" type="button" :class="primaryBtn" @click="restart">回大廳再玩一局</button>
                        <p v-else class="m-0 text-base text-ink-muted">等玩家回大廳…</p>
                    </div>
                </section>

                <!-- 對局中的次要動作 -->
                <div v-else-if="phase === 'playing'" class="flex flex-wrap items-center justify-center gap-2">
                    <button type="button" :class="secondaryBtn" :aria-pressed="showDist" @click="showDist = !showDist">
                        {{ showDist ? '隱藏最短路徑' : '顯示最短路徑' }}
                    </button>
                    <button v-if="isPlayer && view.active[view.mySeat]" type="button" :class="secondaryBtn" @click="confirmResign">投降</button>
                    <button v-else-if="roomState.isHost" type="button" :class="secondaryBtn" @click="confirmAbort">中止對局</button>
                </div>
            </template>
        </main>

        <Transition name="toast">
            <div v-if="toast.show" :class="['toast', 'show', toast.type]">{{ toast.msg }}</div>
        </Transition>
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuoridor } from '../composables/useQuoridor.js'
import { useQuoridorSfx } from '../composables/useQuoridorSfx.js'
import { getSavedNickname, saveNickname } from '@/shared/data/identity.js'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import RoomHeader from '@/shared/components/room/RoomHeader.vue'
import RoomLobby from '@/shared/components/room/RoomLobby.vue'
import RoomNicknameGate from '@/shared/components/room/RoomNicknameGate.vue'
import RoomBlocked from '@/shared/components/room/RoomBlocked.vue'
import RoomSpectatorBar from '@/shared/components/room/RoomSpectatorBar.vue'
import QdBoard from '../components/QdBoard.vue'
import QdPlayerCard from '../components/QdPlayerCard.vue'
import QdSoundButton from '../components/QdSoundButton.vue'
import { END_REASON_TEXT } from '../data/constants.js'

const route = useRoute()
const router = useRouter()

const {
    state, roomState, connect,
    start, move, placeWall, resign, restart,
    clearError, clearNotice, disconnect, copyInviteLink,
    kickPlayer, transferHost, leaveRoom, upgradeFromSpectator,
} = useQuoridor()

const { playSfx, haptic, startSfx, stopSfx } = useQuoridorSfx()

// ── 按鈕樣式（照設計系統的膠囊按鈕寫法）─────────────────────────
const btnBase = 'inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-0 px-6 text-base font-medium transition-[background-color,scale,opacity] duration-150 ease-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none'
const primaryBtn = `${btnBase} bg-brand text-on-brand`
const secondaryBtn = `${btnBase} bg-raised text-ink shadow-(--shadow-tile) enabled:hover:bg-fill`
const segClass = on => `inline-flex h-9 cursor-pointer items-center justify-center rounded-full border-0 px-4 text-base transition-[background-color] duration-150 ease-soft disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none ${on ? 'bg-brand text-on-brand' : 'bg-transparent text-ink enabled:hover:bg-hairline'}`

// 每人擋板數（2 人局 10 片；與伺服器 WALLS_BY_PLAYERS 一致，只用於大廳說明文字）
const WALLS_PER_PLAYER = 10

// ── Toast ─────────────────────────────────────────────────────────
const toast = ref({ show: false, msg: '', type: '' })
let _toastTimer = null
function showToast(msg, type = '', duration = 3000) {
    toast.value = { show: true, msg, type }
    clearTimeout(_toastTimer)
    _toastTimer = setTimeout(() => { toast.value.show = false }, duration)
}

// ── 被拒的擋板（堵死路徑）閃紅 ────────────────────────────────────
const denied = ref(null)
let _deniedTimer = null
let lastTry = null
function flashDenied(w) {
    denied.value = { ...w, t: Date.now() }
    clearTimeout(_deniedTimer)
    _deniedTimer = setTimeout(() => { denied.value = null }, 900)
}

watch(() => state.error, (m) => {
    if (!m || !roomState.room) return
    if (state.errorCode === 'WALL_BLOCKS_PATH' && lastTry) flashDenied(lastTry)
    if (view.value) playSfx('deny')
    showToast(m, 'error')
    clearError()
})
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
const opts = computed(() => view.value?.options ?? { players: 2, mode: 'classic' })
const isPlayer = computed(() => (view.value?.mySeat ?? -1) >= 0)
const seats = computed(() => (view.value?.players ?? []).map((_, i) => i))

const nameOfSeat = seat => names.value[view.value?.players?.[seat]] ?? ''
const isOnlineSeat = seat => view.value?.online?.[view.value?.players?.[seat]] !== false
const initials = computed(() => seats.value.map(s => Array.from(nameOfSeat(s))[0] ?? ''))

const canMove = computed(() => phase.value === 'playing' && view.value.mySeat >= 0 && view.value.mySeat === view.value.turn)
const myWalls = computed(() => view.value?.wallsLeft?.[view.value.mySeat] ?? 0)

// ── 操作狀態 ──────────────────────────────────────────────────────
const mode = ref('move')       // 'move' | 'wall'
const orient = ref('h')        // 'h' | 'v'
const showDist = ref(false)    // 最短路徑提示（預設關）
watch(canMove, (v) => { if (!v) mode.value = 'move' })
watch(myWalls, (n) => { if (n <= 0) mode.value = 'move' })

const headerProgress = computed(() => {
    const v = view.value
    if (!v || phase.value === 'waiting') return ''
    return `${v.options.players} 人 · 經典`
})

const statusText = computed(() => {
    const v = view.value
    if (phase.value === 'finished') return '對局結束'
    if (v.mySeat >= 0) {
        if (v.active[v.mySeat] === false) return '你已退場，觀看其他人繼續'
        if (v.turn === v.mySeat) return mode.value === 'wall' ? '放一片擋板，拉長對手的路' : '輪到你了'
        return `等待 ${nameOfSeat(v.turn) || '對手'} 下棋…`
    }
    return `輪到 ${nameOfSeat(v.turn) || '玩家'}`
})

const resultTitle = computed(() => {
    const v = view.value
    if (v.winner === null) return '和局'
    if (v.mySeat >= 0) return v.winner === v.mySeat ? '你贏了' : '你輸了'
    return `${nameOfSeat(v.winner)} 獲勝`
})
const resultDetail = computed(() => {
    const v = view.value
    if (v.endReason === 'goal') return `${nameOfSeat(v.winner)} 先走到了對面`
    return END_REASON_TEXT[v.endReason] ?? ''
})

// 結算後玩家卡上的結果字樣
const outcomeOfSeat = seat => {
    const v = view.value
    if (v.phase !== 'finished' || v.winner === null) return ''
    return v.winner === seat ? '獲勝' : '落敗'
}

function onMove(to) {
    if (canMove.value) move(to)
}
function onWall(wall) {
    if (!canMove.value) return
    lastTry = wall
    placeWall(wall)
}
function onDeny() {
    playSfx('deny')
    showToast(myWalls.value <= 0 ? '擋板用完了' : '這裡已經有擋板了', 'error', 1800)
}

function confirmResign() {
    if (confirm('確定要投降嗎？')) resign()
}
function confirmAbort() {
    if (confirm('要中止這局嗎？會回到大廳。')) restart()
}

async function handleCopyLink() {
    if (await copyInviteLink()) showToast('邀請連結已複製', 'success')
    else showToast(`無法自動複製，請告訴朋友房號 ${roomState.roomId}`, 'error', 5000)
}

// ── 音效 ──────────────────────────────────────────────────────────
// 第一次收到狀態只記錄，不出聲（重新整理、重連時不要突然響一串）
let seen = null
watch(view, (v) => {
    if (!v) { seen = null; return }
    const prev = seen
    seen = { seq: v.startSeq, moves: v.moveCount, phase: v.phase }
    if (!prev) return

    if (v.phase === 'playing' && v.startSeq !== prev.seq) {
        if (v.mySeat === v.turn) playSfx('turn')
        return
    }
    if (v.phase !== 'waiting' && v.moveCount > prev.moves && v.last) {
        const l = v.last
        playSfx(l.type === 'wall' ? 'wall' : l.jumped ? 'jump' : 'step')
        if (l.seat === v.mySeat) haptic(l.type === 'wall' ? 18 : 10)
        if (l.passed?.length) showToast(`${l.passed.map(s => nameOfSeat(s) || '玩家').join('、')} 無路可走，自動跳過`, 'info')
        // 換成我下：稍等一下再提示，避免和落子聲疊在一起
        if (v.phase === 'playing' && v.turn === v.mySeat) setTimeout(() => playSfx('turn'), 160)
    }
    if (v.phase === 'finished' && prev.phase === 'playing') {
        const mine = v.mySeat >= 0
        setTimeout(() => {
            if (!mine) playSfx('win')
            else playSfx(v.winner === v.mySeat ? 'win' : 'lose')
        }, 200)
        if (mine && v.winner === v.mySeat) haptic([30, 40, 30])
    }
}, { immediate: true })

// 對手加入大廳
watch(() => roomState.players.length, (n, old) => {
    if (n > old && phase.value === 'waiting' && old > 0) playSfx('join')
})

// ── 離開 ──────────────────────────────────────────────────────────
function goLobby() {
    disconnect()
    router.push({ name: 'quoridor' })
}
async function goHome() {
    if (phase.value === 'playing' && isPlayer.value
        && !confirm('對局進行中離開會視同認輸。確定要離開嗎？')) return
    await leaveRoom()
    goLobby()
}

// ── 初始化 ────────────────────────────────────────────────────────
onMounted(() => {
    startSfx()

    const roomId = (route.query.id || '').toUpperCase()
    const nickname = route.query.nickname?.trim() || getSavedNickname()
    const isCreating = route.query.create === '1'

    if (!roomId) { router.push({ name: 'quoridor' }); return }
    if (!nickname) {
        showNicknameOverlay.value = true
        return
    }
    // 建立房間後立刻把 create=1 從網址移除，避免 F5 重整時重建
    if (isCreating) router.replace({ name: 'quoridor-room', query: { id: roomId, nickname } })
    connect(roomId, nickname, isCreating)
})

onUnmounted(() => {
    stopSfx()
    clearTimeout(_toastTimer)
    clearTimeout(_deniedTimer)
    disconnect() // 瀏覽器返回鍵離開頁面時也要斷線，避免留下幽靈在線玩家
})
</script>
