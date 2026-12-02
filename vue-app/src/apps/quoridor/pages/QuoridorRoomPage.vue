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
                    <p :id="playersLabelId" class="m-0 mb-2 text-base text-ink-muted">人數</p>
                    <ToggleGroupRoot type="single" :model-value="String(opts.players)" :disabled="!roomState.isHost" :loop="false"
                        :aria-labelledby="playersLabelId" class="grid grid-cols-2 gap-2 max-sm:grid-cols-1"
                        @update:model-value="v => { if (v) setOptions({ players: Number(v) }) }">
                        <ToggleGroupItem v-for="c in PLAYER_CHOICES" :key="c.value" :value="String(c.value)"
                            :disabled="c.value < roomState.players.length" :class="choiceClass">
                            <span class="text-lg text-ink">{{ c.title }}</span>
                            <span class="text-base leading-snug text-ink-muted">{{ c.desc }}</span>
                        </ToggleGroupItem>
                    </ToggleGroupRoot>
                    <p v-if="roomState.players.length > 2 && roomState.isHost" class="m-0 mt-2 text-base text-ink-faint">
                        目前已有 {{ roomState.players.length }} 人入座，無法改成更少人數；要先請人離開或踢人。
                    </p>

                    <p class="m-0 mt-4 text-base leading-relaxed text-ink-muted">
                        <template v-if="opts.players === 4">
                            經典模式 · 4 人：每人 {{ WALLS_BY_PLAYERS[4] }} 片擋板，順時針輪流（下 → 左 → 上 → 右）。
                            四人從四邊出發，各自要走到正對面的那一邊：下方走到上緣、上方走到下緣、左方走到右緣、右方走到左緣。
                            中途投降或離開的人棋子退場、擋板留在盤上，剩最後一人時由他獲勝。
                        </template>
                        <template v-else>
                            經典模式 · 2 人：先走到對面底線的人獲勝，每人 {{ WALLS_BY_PLAYERS[2] }} 片擋板。
                        </template>
                        先手每局輪流交換。
                    </p>
                </template>
            </RoomLobby>

            <!-- ═════════ 對局／結算 ═════════ -->
            <template v-else>
                <!-- 玩家卡依回合順序排列（4 人：下 → 左 → 上 → 右），閱讀順序 = 出手順序 -->
                <ol class="m-0 grid list-none grid-cols-2 gap-3 p-0 max-sm:gap-2" aria-label="玩家，依出手順序">
                    <li v-for="seat in orderedSeats" :key="seat" class="min-w-0">
                        <QdPlayerCard :seat="seat" :name="nameOfSeat(seat)"
                            :initial="initials[seat]" :walls-left="view.wallsLeft[seat]" :goal="view.goals[seat]"
                            :position="opts.players === 4 ? SEAT_POSITION[seat] : ''"
                            :dist="view.dist[seat]" :show-dist="showDist"
                            :active="phase === 'playing' && view.turn === seat" :is-me="view.mySeat === seat"
                            :online="isOnlineSeat(seat)" :out="view.active[seat] === false"
                            :skipped="skippedSeats.includes(seat)" :outcome="outcomeOfSeat(seat)" />
                    </li>
                </ol>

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
import { ref, computed, watch, useId, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ToggleGroupRoot, ToggleGroupItem } from 'reka-ui'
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
import { WALLS_BY_PLAYERS, PLAYER_CHOICES, SEAT_POSITION, TURN_ORDER_4 } from '../data/constants.js'

const route = useRoute()
const router = useRouter()

const {
    state, roomState, connect,
    setOptions, start, move, placeWall, resign, restart,
    clearError, clearNotice, disconnect, copyInviteLink,
    kickPlayer, transferHost, leaveRoom, upgradeFromSpectator,
} = useQuoridor()

const { playSfx, haptic, startSfx, stopSfx } = useQuoridorSfx()

// ── 按鈕樣式（照設計系統的膠囊按鈕寫法）─────────────────────────
const btnBase = 'inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-0 px-6 text-base font-medium transition-[background-color,scale,opacity] duration-150 ease-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none'
const primaryBtn = `${btnBase} bg-brand text-on-brand`
const secondaryBtn = `${btnBase} bg-raised text-ink shadow-(--shadow-tile) enabled:hover:bg-fill`
const segClass = on => `inline-flex h-9 cursor-pointer items-center justify-center rounded-full border-0 px-4 text-base transition-[background-color] duration-150 ease-soft disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none ${on ? 'bg-brand text-on-brand' : 'bg-transparent text-ink enabled:hover:bg-hairline'}`

const choiceClass = 'flex min-h-11 flex-col items-start gap-1 rounded-inset border-0 p-3 text-left transition-[background-color,box-shadow] duration-150 ease-soft enabled:cursor-pointer disabled:cursor-default disabled:opacity-40 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand bg-fill shadow-[inset_0_0_0_1px_var(--color-hairline)] enabled:hover:bg-hairline data-[state=on]:bg-brand-soft data-[state=on]:shadow-[inset_0_0_0_2px_var(--color-brand)] data-[state=on]:enabled:hover:bg-brand-soft'
const playersLabelId = useId()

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
// 出手順序：與 server/quoridor/gameLogic.js 的 TURN_ORDERS 一致（只用於排版與提示文字）
const orderedSeats = computed(() => (seats.value.length === 4 ? TURN_ORDER_4 : seats.value))
// 剛被自動跳過的座位（留在卡片上直到下一手）
const skippedSeats = computed(() => (phase.value === 'playing' ? view.value?.last?.passed ?? [] : []))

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

// 下一位會輪到的在場玩家（不考慮自動跳過，只用於提示）
const nextSeat = computed(() => {
    const v = view.value
    const order = orderedSeats.value
    const i = order.indexOf(v.turn)
    for (let k = 1; k < order.length; k++) {
        const s = order[(i + k) % order.length]
        if (v.active[s]) return s
    }
    return -1
})
const label = seat => (view.value.mySeat === seat ? '你' : nameOfSeat(seat) || '玩家')

const statusText = computed(() => {
    const v = view.value
    if (phase.value === 'finished') return '對局結束'
    const four = opts.value.players === 4
    const next = four && nextSeat.value >= 0 && nextSeat.value !== v.turn ? `，下一位是${label(nextSeat.value)}` : ''
    if (v.mySeat >= 0) {
        if (v.active[v.mySeat] === false) return '你已退場，觀看其他人繼續'
        if (v.turn === v.mySeat) return (mode.value === 'wall' ? '放一片擋板，拉長對手的路' : '輪到你了') + next
        return `輪到 ${label(v.turn)}${four ? `（${SEAT_POSITION[v.turn]}）` : ''}${next}`
    }
    return `輪到 ${label(v.turn)}${four ? `（${SEAT_POSITION[v.turn]}）` : ''}${next}`
})

const resultTitle = computed(() => {
    const v = view.value
    if (v.winner === null) return opts.value.players === 4 ? '平手' : '和局'
    if (v.mySeat === v.winner) return '你贏了'
    // 4 人局：非贏家不一定「輸」（可能早就退場），統一說誰獲勝
    if (v.mySeat >= 0 && opts.value.players === 2) return '你輸了'
    return `${nameOfSeat(v.winner)} 獲勝`
})
const resultDetail = computed(() => {
    const v = view.value
    const four = opts.value.players === 4
    const w = nameOfSeat(v.winner) || '玩家'
    if (v.endReason === 'goal') return `${w} 先走到了對面`
    if (v.endReason === 'stalemate') return four ? '所有人都無路可走，本局平手' : '雙方都無路可走，本局平手'
    if (four) return `其他玩家都已退場，${w} 是最後留下的人`
    return v.endReason === 'leave' ? '對手離開了房間' : '對手投降'
})

// 結算後玩家卡上的結果字樣（已退場者由卡片自己顯示「已退場」）
const outcomeOfSeat = seat => {
    const v = view.value
    if (v.phase !== 'finished') return ''
    if (v.winner === null) return '平手'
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
    const msg = opts.value.players === 4
        ? '確定要投降嗎？你的棋子會退場、擋板仍留在盤上，其他人繼續比賽，你只能觀戰。'
        : '確定要投降嗎？'
    if (confirm(msg)) resign()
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
    seen = { seq: v.startSeq, moves: v.moveCount, phase: v.phase, active: [...(v.active ?? [])] }
    if (!prev) return

    // 4 人局有人退場（投降或離開）：不一定增加 moveCount，所以另外比對在場名單
    if (v.phase === 'playing' && v.options.players === 4 && v.startSeq === prev.seq) {
        const gone = v.active.map((on, s) => (!on && prev.active[s] ? s : -1)).filter(s => s >= 0)
        if (gone.length) {
            const who = gone.map(label).join('、')
            // toast 是單行，手機上文字要短
            const skipped = v.last?.passed?.length ? `；${v.last.passed.map(label).join('、')} 自動跳過` : ''
            showToast(`${who} 退場，擋板保留${skipped}`, 'info', skipped ? 4500 : 3000)
        }
    }

    if (v.phase === 'playing' && v.startSeq !== prev.seq) {
        if (v.mySeat === v.turn) playSfx('turn')
        return
    }
    if (v.phase !== 'waiting' && v.moveCount > prev.moves && v.last) {
        const l = v.last
        playSfx(l.type === 'wall' ? 'wall' : l.jumped ? 'jump' : 'step')
        if (l.seat === v.mySeat) haptic(l.type === 'wall' ? 18 : 10)
        if (l.passed?.length) showToast(`${l.passed.map(label).join('、')} 無路可走，自動跳過`, 'info')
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
    if (phase.value === 'playing' && isPlayer.value && view.value.active[view.value.mySeat] !== false) {
        const msg = opts.value.players === 4
            ? '對局進行中離開，你的棋子會退場（擋板保留），其他人繼續比賽。確定要離開嗎？'
            : '對局進行中離開會視同認輸。確定要離開嗎？'
        if (!confirm(msg)) return
    }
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
