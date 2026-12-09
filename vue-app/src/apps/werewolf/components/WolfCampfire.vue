<template>
    <section aria-label="營火盤面" class="relative flex min-h-0 min-w-0 flex-col gap-1.5">
        <!-- 3D 視窗：拖曳轉頭；點角色或頭上標籤選人 -->
        <div ref="viewportEl" tabindex="0" role="group"
            aria-label="營火場景。拖曳畫面或用左右方向鍵轉頭；也可以用下方座位條選人。"
            class="ww-viewport relative isolate min-h-0 flex-1 touch-none select-none overflow-hidden rounded-tile bg-[#070b14] shadow-(--shadow-tile) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            @keydown="onViewportKey">
            <canvas ref="canvasEl" class="block size-full" :class="ready ? '' : 'opacity-0'" aria-hidden="true"></canvas>

            <!-- 載入中（座位條已可使用） -->
            <div v-if="!ready" class="pointer-events-none absolute inset-0 grid place-items-center text-ink-muted" role="status">
                <div class="flex flex-col items-center gap-2">
                    <span class="spinner"></span>
                    <span class="text-base">營火生起中…</span>
                </div>
            </div>

            <!-- 出局者／觀戰者的夜晚：稍微壓暗（和 2D 盤面一致） -->
            <div class="pointer-events-none absolute inset-0 bg-black/30 transition-opacity duration-700 motion-reduce:transition-none"
                :class="isNight && !pick && !eyesClosed ? 'opacity-100' : 'opacity-0'" aria-hidden="true"></div>

            <!-- 頭上標籤：位置由 three/scene.js 每格直接寫入 transform（不經 Vue 反應式，12 個標籤不會拖慢畫面） -->
            <div v-show="!eyesClosed" class="pointer-events-none absolute inset-0 isolate overflow-hidden">
                <button v-for="it in items" :key="it.seat.id" :ref="el => setLabelRef(it.seat.id, el)" type="button"
                    class="ww-label pointer-events-auto absolute left-0 top-0 flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-center gap-px rounded-2xl border-0 bg-black/55 px-1.5 py-0.5 text-white backdrop-blur-sm transition-[box-shadow,opacity] duration-150 ease-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                    :class="[labelRing(it), it.seat.alive || it.standing ? '' : 'opacity-60']"
                    style="visibility: hidden" tabindex="-1" :aria-label="it.aria" :aria-pressed="it.selectable ? it.selected : undefined"
                    @click="emit('seat-click', it.seat)">
                    <span class="flex items-center gap-1">
                        <span class="min-w-6 rounded-full px-1.5 text-center text-lg font-bold leading-6 tabular-nums"
                            :class="it.selected ? 'bg-brand text-on-brand' : it.speaking || it.acting ? 'bg-lemon text-black' : 'bg-white/15'">{{ it.seat.seatNo }}</span>
                        <span v-if="it.isMe" class="rounded-full bg-brand px-1.5 text-sm font-medium leading-5 text-on-brand">我</span>
                        <WwIcon v-else-if="it.mate" kind="role" id="wolf" :size="18" class="ww-extra" />
                        <WwIcon v-if="it.seat.bot" kind="icon" id="bot" :size="16" class="ww-extra" />
                        <WwIcon v-if="it.speaking" kind="icon" id="speaking" :size="18" class="ww-extra animate-pulse motion-reduce:animate-none" />
                        <span v-if="it.voted" class="ww-extra text-sm text-success-text" aria-hidden="true">✓</span>
                        <!-- 幽靈夜視：被選中的人頭上的標記（狼刀、查驗、解藥、毒藥、守護） -->
                        <span v-if="it.awake" class="text-base leading-none" title="正在睜眼" aria-hidden="true">👁️</span>
                        <span v-for="(m, mi) in it.marks" :key="mi" class="text-base leading-none" :title="m.label" aria-hidden="true">{{ m.icon }}</span>
                    </span>
                    <span v-if="!compactNames" class="ww-nick max-w-[5.5rem] truncate text-sm leading-4 text-white/85">{{ it.seat.nickname }}</span>
                    <!-- 狀態：發言中、查驗結果、出局原因、結算身份 -->
                    <span v-if="it.status.text || it.revealing" class="flex max-w-[6.5rem] items-center gap-0.5 truncate text-sm leading-4"
                        :class="[it.status.tone, it.revealing ? 'ww-reveal' : '']" :style="it.revealing ? { animationDelay: `${it.revealDelay}s` } : undefined">
                        <WwIcon v-if="it.revealing" kind="role" :id="it.seat.role" :size="16" />
                        <WwIcon v-else-if="it.check" kind="role" :id="it.check.isWolf ? 'wolf' : 'villager'" :size="16" />
                        {{ compactNames && it.revealing ? '' : (it.status.short ?? it.status.text) }}
                    </span>
                    <!-- 我自己貼的標記（只有我看得到） -->
                    <span v-if="it.tagEmojis.length" class="flex items-center gap-0.5 text-sm leading-5" title="我的標記">
                        <span v-for="(e, i) in it.tagEmojis" :key="i">{{ e }}</span>
                    </span>
                    <!-- 收到的互動：動作圖示；減少動態時，丟東西也改成圖示淡入 -->
                    <span v-for="f in it.floats" :key="f.n" class="ww-float pointer-events-none absolute -top-9 left-1/2 text-3xl leading-none" aria-hidden="true">{{ f.icon }}</span>
                    <span v-if="it.count" class="absolute -right-1.5 -top-1.5 grid min-w-6 place-items-center rounded-full bg-brand px-1.5 text-base font-bold leading-6 text-on-brand">{{ it.count }}</span>
                </button>
            </div>

            <!-- 被丟中：番茄汁留在畫面上約 10 秒（第一人稱時角色是自己，所以蓋在畫面上）、花瓣、拖鞋晃一下 -->
            <div v-if="selfHit" :key="selfHit.n" class="ww-selfhit pointer-events-none absolute inset-0 z-[4]" :class="'ww-selfhit-' + selfHit.item" aria-hidden="true">
                <span v-if="selfHit.item === 'flower'" class="absolute left-1/2 top-1/3 -translate-x-1/2 text-5xl">🌸</span>
            </div>

            <!-- 閉眼：夜晚不是我的行動步驟時，眼皮闔上、畫面全黑（只看自己的 me.prompt / pick 決定，所有人看到的規則一樣） -->
            <div class="absolute inset-0 z-[5] grid place-items-center bg-[#05080a] transition-opacity duration-700 motion-reduce:transition-none"
                :class="eyesClosed ? 'opacity-100' : 'pointer-events-none opacity-0'" :data-eyes="eyesClosed ? 'closed' : 'open'" :role="eyesClosed ? 'status' : undefined" :aria-hidden="!eyesClosed">
                <div class="flex flex-col items-center gap-1 px-4 text-center">
                    <WwIcon id="night" :size="32" />
                    <p class="m-0 font-display text-2xl text-[#E8ECF2]">天黑請閉眼</p>
                    <p class="m-0 text-base text-[#A8B0BC]">有行動時會自動睜開</p>
                </div>
            </div>

            <!-- 畫面外有人在發言：邊緣箭頭，點了就轉過去 -->
            <button v-for="a in (eyesClosed ? [] : arrows)" :key="a.side" type="button"
                class="absolute top-1/2 z-10 flex min-h-11 -translate-y-1/2 cursor-pointer items-center gap-1 rounded-full border-0 bg-lemon px-3 text-base font-medium text-black shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                :class="a.side === 'left' ? 'left-2' : 'right-2 flex-row-reverse'" :aria-label="`${a.label}，點一下轉過去`"
                @click="goTo(a.id)">
                <svg viewBox="0 0 20 20" class="size-5 shrink-0" :class="a.side === 'left' ? '' : 'rotate-180'" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4 6 10l6 6" /></svg>
                <span>{{ a.label }}</span>
            </button>

            <!-- 2D / 3D 切換（左上，和右上的「看全場」對稱）；3D 開著時按它回到 2D 座位格 -->
            <button type="button" aria-label="切換成 2D 座位格" title="切換成 2D 座位格" aria-pressed="true"
                class="absolute left-2 top-2 z-10 inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border-0 bg-black/60 px-3 text-base font-bold text-white backdrop-blur-sm transition-[background-color,scale] duration-150 ease-soft hover:bg-black/75 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                @click="emit('toggle-mode')">3D</button>

            <!-- 看全場 -->
            <button v-if="canLook && !eyesClosed" type="button"
                class="absolute right-2 top-2 z-10 inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border-0 bg-black/60 px-3.5 text-base text-white backdrop-blur-sm transition-[background-color,scale] duration-150 ease-soft hover:bg-black/75 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                :aria-pressed="mode === 'overview'" @click="toggleOverview">
                <svg viewBox="0 0 20 20" class="size-5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M1.5 10S4.5 4.5 10 4.5 18.5 10 18.5 10 15.5 15.5 10 15.5 1.5 10 1.5 10Z" /><circle cx="10" cy="10" r="2.5" />
                </svg>
                {{ mode === 'overview' ? '回到座位' : '看全場' }}
            </button>

            <!-- 操作提示：第一次拖曳或幾秒後消失 -->
            <p v-if="ready && hint && !eyesClosed" class="pointer-events-none absolute inset-x-0 bottom-2 z-10 m-0 text-center text-sm text-white/80 [text-shadow:0_1px_3px_rgba(0,0,0,0.8)]">
                {{ canLook ? '拖曳畫面轉頭・點頭上的號碼選人' : '拖曳畫面旋轉・點頭上的號碼選人' }}
            </p>
        </div>

        <!-- 座位條 -->
        <WolfSeatStrip :items="items" @seat-click="s => emit('seat-click', s)" />

        <!-- 入夜前緩衝倒數：請大家把語音麥克風關掉（全員同步） -->
        <Transition name="phase-fade">
            <div v-if="inPrelude" class="pointer-events-none absolute inset-0 z-20 grid place-items-center p-3" role="status">
                <div class="flex max-w-[90%] flex-col items-center gap-1 rounded-tile bg-black/80 px-6 py-4 text-center text-white shadow-lg backdrop-blur-sm">
                    <WwIcon id="mute" :size="40" />
                    <p class="m-0 text-2xl font-bold">請準備關閉麥克風</p>
                    <p class="m-0 font-mono text-5xl font-bold tabular-nums">{{ Math.max(1, remaining) }}</p>
                </div>
            </div>
        </Transition>

        <!-- 公告：天亮 / 放逐結果 -->
        <Transition name="phase-fade">
            <div v-if="announce" class="pointer-events-none absolute inset-0 z-20 grid place-items-center p-3">
                <div class="max-w-[90%] rounded-tile bg-black/80 px-5 py-4 text-center text-white shadow-lg backdrop-blur-sm">
                    <p class="m-0 text-2xl font-bold">{{ announce.title }}</p>
                    <p v-if="announce.body" class="m-0 mt-1 text-lg">{{ announce.body }}</p>
                </div>
            </div>
        </Transition>
    </section>
</template>

<script setup>
// 月夜村莊 — 3D 營火盤面。props / emit 與 WolfBoard 相同（可互換），額外：
//   offlineIds（選填）：斷線的玩家 id，3D 裡半透明；fallback 事件：3D 無法使用時通知房間頁改用 2D。
// three.js 只在這裡動態載入（vite 會把它與 ../three/ 打成 three-* 分包，PWA 不預先快取）。
//
// 防洩密：3D 只用 buildView 給這位玩家的公開資料。夜晚所有角色姿勢一致（sleep）；
// 「可選光圈」「已選」只對自己顯示（和 WolfBoard 的 pick / chosenId 同一份來源），不依角色身份改變任何東西。
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import WolfSeatStrip from './WolfSeatStrip.vue'
import WwIcon from './WwIcon.vue'
import { useWwSeatInfo, seatStatus, seatAria, floatsFor } from '../composables/useWwSeatInfo.js'
import { emojiOfTag } from '../composables/useWwTags.js'
import { autoLook, COLOR_HEX } from '../data/looks.js'
import { PICK_ICON, PICK_LABEL } from '../data/play.js'

const props = defineProps({
    view: { type: Object, required: true },
    phase: { type: String, required: true },
    me: { type: Object, default: null },
    myId: { type: String, default: null },
    isNight: Boolean,
    mateIds: { type: Array, required: true },
    votedIds: { type: Array, required: true },
    seatById: { type: Object, required: true },
    isSpeaker: { type: Function, required: true },
    pick: { type: Object, default: null },
    chosenId: { type: String, default: null },
    tags: { type: Object, required: true },
    inPrelude: Boolean,
    remaining: { type: Number, required: true },
    announce: { type: Object, default: null },
    offlineIds: { type: Array, default: () => [] },
    // 互動（選填）：收到的事件、誰在看誰、番茄汁、是否正在選互動目標
    fxEvents: { type: Array, default: () => [] },
    gazes: { type: Object, default: () => ({}) },
    stains: { type: Object, default: () => ({}) },
    aiming: Boolean,
})
const emit = defineEmits(['seat-click', 'fallback', 'gaze', 'toggle-mode'])

const { isActing, seatCount, checkOf } = useWwSeatInfo(props)

const viewportEl = ref(null)
const canvasEl = ref(null)
const ready = ref(false)
const mode = ref('first')
const hint = ref(true)
const arrows = ref([])
// 看全場且人多時，標籤只留號碼與狀態（暱稱在座位條上，完整資訊在 aria-label），避免互相蓋住
// 夜晚閉眼：存活的人在不是自己行動的時候（含入夜倒數）閉眼全黑；輪到我（me.prompt 未完成或有可選目標）才睜眼
const eyesClosed = computed(() => {
    const m = props.me
    if (props.phase !== 'night' || !m?.alive) return false
    const awake = !!props.pick || (!!m.prompt && !m.prompt.done)
    return props.inPrelude || !awake
})
const ghostView = computed(() => props.me?.ghost ?? null)   // 只有具幽靈資格的人才有（其他人一律 null）
const prefersReduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const compactNames = computed(() => mode.value === 'overview' && props.view.seats.length > 8)

// 幽靈夜視：誰被選中（只有幽靈的視圖有 picks；活人永遠是空的）
const ghostMarks = computed(() => {
    const out = {}
    for (const pk of Object.values(ghostView.value?.picks ?? {})) {
        if (pk.target) (out[pk.target] ??= []).push({ icon: PICK_ICON[pk.act], label: PICK_LABEL[pk.act] })
    }
    return out
})

// ── 座位資料（標籤、座位條共用）──────────────────────────────────────
const standingId = computed(() => ((props.phase === 'lastwords' || props.phase === 'hunter') ? props.view?.actorId ?? null : null))
const items = computed(() => props.view.seats.map((s, i) => {
    const speaking = props.isSpeaker(s.id)
    const revealDelay = props.phase === 'finished' ? i * 0.25 : null
    const revealing = revealDelay !== null && !!s.role
    const check = checkOf(s.id)
    const status = seatStatus({ seat: s, speaking, check, revealing })
    const tagList = props.tags[s.id] ?? []
    const selected = props.chosenId === s.id
    return {
        seat: s, look: s.look ?? autoLook(s.seatNo), isMe: s.id === props.myId, mate: props.mateIds.includes(s.id),
        speaking, acting: isActing(s.id), voted: props.votedIds.includes(s.id),
        selectable: (!!props.pick && props.pick.ok(s.id)) || (props.aiming && s.id !== props.myId && (s.alive || props.phase === 'lobby')),
        selected, count: seatCount(s.id), check, status, revealing, revealDelay,
        marks: ghostMarks.value[s.id] ?? [],
        awake: !!ghostView.value && !!nightAwake.value[s.id],   // 幽靈夜視：這位正在睜眼（和「被選中」的標記分開）
        floats: floatsFor(s.id, props.fxEvents).filter(f => !f.hit || prefersReduced),
        standing: standingId.value === s.id, tagEmojis: tagList.map(emojiOfTag).filter(Boolean),
        aria: seatAria({ seat: s, isMe: s.id === props.myId, status: status.text, selected, tags: tagList }),
    }
}))

function labelRing(it) {
    if (it.selected) return 'shadow-[0_0_0_3px_var(--color-brand)]'
    if (it.speaking || it.acting) return 'shadow-[0_0_0_2px_var(--color-lemon)]'
    if (it.selectable) return 'shadow-[0_0_0_2px_var(--color-brand)]'
    if (it.isMe) return 'shadow-[0_0_0_2px_var(--color-ink-faint)]'
    return ''
}

// ── 3D 姿勢 ───────────────────────────────────────────────────────────
// 姿勢只由「公開階段」＋「這位玩家自己有權看到的資料」決定：
//  - 夜晚：所有活人都是低頭閉眼（sleep），不分身份、不分是否輪到行動。
//  - 例外只有兩種，而且都只出現在有權限的人自己的畫面：
//    狼人步驟的狼（me.prompt.step === 'wolves'）看得到狼同伴睜眼、指向被提名者；
//    幽靈（me.ghost，遺言／開槍結束後）看得到目前睜眼的人、選了誰。
const winnerIds = computed(() => props.view?.result?.winnerIds ?? [])
const nightAwake = computed(() => {
    const out = {}
    if (props.phase !== 'night' || props.inPrelude) return out
    const m = props.me
    if (m?.alive && m.prompt?.step === 'wolves') {
        out[props.myId] = true
        for (const id of props.mateIds) if (props.seatById[id]?.alive) out[id] = true
    } else if (ghostView.value?.wake) {
        for (const id of ghostView.value.wake.ids) out[id] = true
    }
    return out
})
// 這個座位的手指向誰：{ point: 座位 id } 或 { cross: true }（棄票、跳過）
function pointOf(id) {
    if (props.phase === 'exile') { // 放逐結果公告時，全員同時指向自己投的人（資料是公開的 lastVote.votes）
        const v = props.view?.lastVote?.votes?.[id]
        if (v === 'abstain') return { cross: true }
        if (v) return { point: v }
    }
    if (props.phase === 'night' && !props.inPrelude) {
        if (props.me?.alive && props.me.prompt?.step === 'wolves' && nightAwake.value[id]) {
            const t = props.me.wolfMarks?.[id]
            return t ? { point: t } : {}
        }
        const pk = ghostView.value?.picks?.[id]
        if (pk && nightAwake.value[id]) return pk.act === 'skip' ? { cross: true } : pk.target ? { point: pk.target } : {}
    }
    return {}
}
function describeSeat(it) {
    const s = it.seat
    const standing = it.standing
    let pose = 'idle'
    if (props.phase === 'finished') pose = s.alive ? (winnerIds.value.includes(s.id) ? 'cheer' : 'slump') : 'idle'
    else if (standing) pose = 'stand'
    else if (it.speaking) pose = 'speak'
    else if (props.phase === 'dealing') pose = 'card'      // 發牌：每個人都是同一個看牌動作
    else if (props.phase === 'night' && !nightAwake.value[s.id]) pose = 'sleep'
    const offline = props.offlineIds.includes(s.id)
    const dead = !s.alive && !standing && props.phase !== 'lobby'
    return {
        id: s.id, look: { ...it.look, hex: COLOR_HEX[it.look.color] }, pose,
        dead, ghost: dead, // 座位留墓碑、角色變幽靈飄到外圈（所有人看到的外觀一樣；幽靈的動作與頻道才有資格限制）
        opacity: standing && !s.alive ? 0.55 : dead ? 0.55 : offline ? 0.45 : 1,
        ...pointOf(s.id),
        selectable: it.selectable, selected: it.selected, speaking: it.speaking,
    }
}

// ── three 場景 ─────────────────────────────────────────────────────
let sceneApi = null
let ro = null
let disposed = false
const labelEls = new Map()
const setLabelRef = (id, el) => { if (el) labelEls.set(id, el); else labelEls.delete(id) }
const canLook = computed(() => !!props.myId && props.view.seats.some(s => s.id === props.myId))

const layoutKey = computed(() => `${props.view.seats.map(s => s.id).join('|')}#${props.myId ?? ''}`)

function syncSeats() {
    if (!sceneApi) return
    sceneApi.setSeats(items.value.map(describeSeat))
}

let lastArrowKey = ''
let viewW = 390, viewH = 300
const LABEL_HALF_W = 44
const sizeCache = new Map()
function labelSize(el, far) {
    const c = sizeCache.get(el), t = performance.now()
    if (c && c.far === far && t - c.t < 700) return c
    const r = { far, t, w: el.offsetWidth || 60, h: el.offsetHeight || 44 }
    sizeCache.set(el, r)
    return r
}
function onLabels(list) {
    const many = props.view.seats.length > 8
    const vis = list.filter(p => p.onscreen && !p.hiddenSelf && labelEls.get(p.id)).sort((a, b) => a.dist - b.dist)
    // 人多時，遠處（擠在畫面中間）的標籤先縮成只有號碼
    const dmin = vis[0]?.dist ?? 0, dmax = vis[vis.length - 1]?.dist ?? 0
    const cut = dmin + 0.3 * (dmax - dmin)
    // 標籤避讓：由近到遠放；與已放好的相交時，先縮成只有號碼，還是相交就往上錯開，確保每個號碼都看得到
    // 畫面上的按鈕也當成障礙物（左上 2D/3D 切換、右上看全場），標籤不能被它們蓋住
    const placed = [{ x0: 0, x1: 8 + 64, y0: 0, y1: 8 + 44 + 4 }]
    if (canLook.value && !eyesClosed.value) placed.push({ x0: viewW - 8 - 132, x1: viewW, y0: 0, y1: 8 + 44 + 4 })
    const hit = (x, y, w, h) => placed.some(r => x - w / 2 < r.x1 && x + w / 2 > r.x0 && y - h < r.y1 && y > r.y0)
    const shown = new Set()
    // 依序試：原位 → 往上錯開（不超出上緣）→ 往下錯開；都不行就縮成只有號碼再試一次，最後放在碰撞最少的位置，號碼一定畫出來
    const place = (x0, y0, w, h) => {
      for (const dx of [0, -0.7, 0.7, -1.4, 1.4]) { // 垂直錯不開時，再左右挪一點
        const x = Math.min(viewW - w / 2, Math.max(w / 2, x0 + dx * w))
        for (let i = 0; i < 8; i++) { const y = y0 - i * h * 0.6; if (y - h < 0) break; if (!hit(x, y, w, h)) return { x, y } }
        for (let i = 1; i <= 8; i++) { const y = y0 + i * h * 0.6; if (y > (viewH - 4)) break; if (!hit(x, y, w, h)) return { x, y } }
      }
      return null
    }
    for (const p of vis) {
        const el = labelEls.get(p.id)
        let far = many && (mode.value === 'overview' || p.dist > cut) // 看全場人多時一律只留號碼
        el.classList.toggle('ww-far', far)
        let { w, h } = labelSize(el, far)
        // 標籤中心在畫面內但會被邊緣切到時，往內縮，才點得到
        const x = Math.min(viewW - Math.max(LABEL_HALF_W, w / 2), Math.max(Math.max(LABEL_HALF_W, w / 2), p.x))
        const y0 = Math.max(h, p.y)
        let pos = place(x, y0, w, h)
        if (pos === null && !far) { far = true; el.classList.add('ww-far'); ({ w, h } = labelSize(el, true)); pos = place(x, Math.max(h, p.y), w, h) }
        if (pos === null) pos = { x, y: Math.max(h, p.y) }
        placed.push({ x0: pos.x - w / 2, x1: pos.x + w / 2, y0: pos.y - h, y1: pos.y })
        el.style.visibility = 'visible'
        el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -100%)`
        el.style.zIndex = String(Math.max(1, 500 - Math.round(p.dist * 20)))
        shown.add(p.id)
    }
    for (const [id, el] of labelEls) if (!shown.has(id)) el.style.visibility = 'hidden'

    // 畫面外有人在發言、或丟東西給我：邊緣箭頭（左右各最多一個）
    const callers = new Map() // 座位 id → 說明
    for (const i of items.value) if (i.speaking || i.acting) callers.set(i.seat.id, `${i.seat.seatNo} 號${i.speaking ? '發言中' : '行動中'}`)
    for (const e of props.fxEvents) if (e.kind === 'throw' && e.target === props.myId && e.from !== props.myId) {
        const it = items.value.find(x => x.seat.id === e.from)
        callers.set(e.from, `${it?.seat.seatNo ?? ''} 號丟東西給你`)
    }
    const byKey = {}
    for (const p of list) {
        if (p.onscreen || mode.value !== 'first' || p.id === props.myId || !callers.has(p.id)) continue
        byKey[p.side] ??= { id: p.id, side: p.side, label: callers.get(p.id) }
    }
    const out = ['left', 'right'].filter(sd => byKey[sd]).map(sd => byKey[sd])
    const key = out.map(a => `${a.side}${a.id}${a.label}`).join(',')
    if (key !== lastArrowKey) { lastArrowKey = key; arrows.value = out }
}

async function boot() {
    try {
        // 動態 import：vite 會把 three 與 ../three/ 一起打成 three-* 分包
        const mod = await import('../three/scene.js')
        if (disposed) return
        const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        const coarse = !!window.matchMedia?.('(pointer: coarse)').matches
        sceneApi = mod.createScene(canvasEl.value, {
            reducedMotion: reduced, coarse,
            onLabels, onPick: id => { const s = props.seatById[id]; if (s) emit('seat-click', s) },
            onModeChange: m => { mode.value = m },
            onHit: onSceneHit,
            onContextLost: () => { lostTimer = setTimeout(() => fail('context-lost'), 4000) },
            onContextRestored: () => { clearTimeout(lostTimer) },
        })
        sceneApi.setLayout(props.view.seats.map(s => s.id), props.myId)
        sceneApi.setNight(props.isNight)
        mode.value = sceneApi.mode
        syncSeats()
        const r = viewportEl.value.getBoundingClientRect()
        viewW = r.width; viewH = r.height
        sceneApi.setProfile(profileFor(r.width))
        sceneApi.resize(r.width, r.height)
        ro = new ResizeObserver(([e]) => {
            const { width, height } = e.contentRect
            if (width && height) { viewW = width; viewH = height; sceneApi?.setProfile(profileFor(width)); sceneApi?.resize(width, height) }
        })
        ro.observe(viewportEl.value)
        ready.value = true
        setTimeout(() => { hint.value = false }, 7000)
        lastFxN = props.fxEvents.reduce((m, e) => Math.max(m, e.n), 0)
        applyGazes(true)
        // 轉頭同步：每 0.25 秒看一次「我在看哪個座位」，是否送出由房間頁決定（沒變不送、後端每秒最多 4 次）
        gazeTimer = setInterval(() => {
            if (!sceneApi || document.hidden) return
            emit('gaze', eyesClosed.value ? null : sceneApi.getGaze())
        }, 250)
    } catch (err) {
        console.warn('[werewolf 3D] 無法使用，改用 2D 盤面：', err)
        fail(err?.name === 'TypeError' || /fetch|import|module|404/i.test(String(err?.message)) ? 'load' : 'webgl')
    }
}
let lostTimer = null, gazeTimer = null
// 電腦版（容器夠寬且是滑鼠）預設真正第一人稱；其他（手機）預設座位後上方
const profileFor = w => (w >= 768 && window.matchMedia?.('(pointer: fine)').matches ? 'desk' : 'mobile')
function fail(reason) {
    if (disposed) return
    teardown()
    emit('fallback', reason)
}
function teardown() {
    clearTimeout(lostTimer); clearInterval(gazeTimer); gazeTimer = null
    ro?.disconnect(); ro = null
    sceneApi?.dispose(); sceneApi = null
}

onMounted(boot)
onBeforeUnmount(() => { disposed = true; teardown() })

watch(layoutKey, () => {
    if (!sceneApi) return
    sceneApi.setLayout(props.view.seats.map(s => s.id), props.myId)
    syncSeats()
})
watch(items, syncSeats)
watch(() => props.phase, (p) => {
    syncSeats()
    // 結算：自動拉到看全場，翻牌的身份才看得到全部（之後仍可手動回到座位）
    if (p === 'finished') sceneApi?.setMode('overview')
})
watch(() => props.offlineIds, syncSeats, { deep: true })
watch(() => props.isNight, v => sceneApi?.setNight(v))
watch(ghostView, syncSeats, { deep: true })
watch(() => props.me?.wolfMarks, syncSeats, { deep: true })

// ── 收到的互動：動作、丟東西、添柴、轉頭 ───────────────────────────────
let lastFxN = 0
watch(() => props.fxEvents, (evs) => {
    if (!sceneApi) return
    for (const e of evs) {
        if (e.n <= lastFxN) continue
        lastFxN = Math.max(lastFxN, e.n)
        if (e.kind === 'emote') sceneApi.playEmote(e.from, e.name, e.target)
        else if (e.kind === 'throw') sceneApi.throwItem(e.from, e.target, e.item)
        else if (e.kind === 'fuel') sceneApi.fuel(e.from)
    }
})
const applied = {}
function applyGazes(force = false) {
    if (!sceneApi) return
    for (const [from, target] of Object.entries(props.gazes)) {
        if (from === props.myId) continue
        if (force || applied[from] !== target) { applied[from] = target; sceneApi.setGaze(from, target) }
    }
    for (const from of Object.keys(applied)) if (!(from in props.gazes)) { delete applied[from]; sceneApi.setGaze(from, null) }
}
watch(() => props.gazes, () => applyGazes(), { deep: true })

// 我被丟中（第一人稱時角色是自己，改在畫面上呈現）
const selfHit = ref(null)
let selfHitTimer = null, selfHitN = 0
function onSceneHit(id, item, isSelf) {
    if (!isSelf) return
    selfHit.value = { item, n: ++selfHitN }
    clearTimeout(selfHitTimer)
    selfHitTimer = setTimeout(() => { selfHit.value = null }, item === 'tomato' ? 10000 : 1800)
}
onBeforeUnmount(() => clearTimeout(selfHitTimer))

// ── 操作：轉頭、看全場、箭頭 ──────────────────────────────────────────
function toggleOverview() {
    if (!sceneApi) return
    sceneApi.setMode(mode.value === 'overview' ? 'first' : 'overview')
    hint.value = false
}
function goTo(id) { sceneApi?.turnTo(id); hint.value = false }
function onViewportKey(e) {
    if (!sceneApi) return
    const step = 0.14
    if (e.key === 'ArrowLeft') { sceneApi.turnBy(step); e.preventDefault(); hint.value = false }
    else if (e.key === 'ArrowRight') { sceneApi.turnBy(-step); e.preventDefault(); hint.value = false }
    else if (e.key === 'ArrowUp') { sceneApi.turnBy(0, 0.05); e.preventDefault() }
    else if (e.key === 'ArrowDown') { sceneApi.turnBy(0, -0.05); e.preventDefault() }
}
</script>

<style scoped>
.ww-label { will-change: transform; }
.ww-float { animation: ww-float-up 2.2s ease-out both; }
@keyframes ww-float-up {
    0% { opacity: 0; transform: translate(-50%, 8px) scale(0.6); }
    15% { opacity: 1; transform: translate(-50%, 0) scale(1.15); }
    70% { opacity: 1; transform: translate(-50%, -12px) scale(1); }
    100% { opacity: 0; transform: translate(-50%, -20px) scale(1); }
}
.ww-selfhit-tomato {
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 220'%3E%3Cg fill='%23b91c1c' fill-opacity='0.92'%3E%3Cpath d='M98 22c22-10 42 4 46 24 24 4 42 26 30 50 12 20-2 44-26 46-8 24-36 30-54 14-22 12-52-2-52-28-22-14-18-44 4-54-2-28 30-48 52-52z'/%3E%3Ccircle cx='30' cy='58' r='9'/%3E%3Ccircle cx='172' cy='30' r='7'/%3E%3Ccircle cx='184' cy='132' r='8'/%3E%3Ccircle cx='20' cy='150' r='6'/%3E%3Cpath d='M82 150h16v54c0 8-16 8-16 0z'/%3E%3Cpath d='M122 148h12v32c0 7-12 7-12 0z'/%3E%3C/g%3E%3Cpath d='M70 52c14-12 36-8 44 4-18-6-32-4-44-4z' fill='%23fecaca' fill-opacity='0.35'/%3E%3C/svg%3E") center 36% / min(46%, 230px) auto no-repeat;
    animation: ww-stain 10s linear both;
}
@keyframes ww-stain { 0%, 85% { opacity: 1; } 100% { opacity: 0; } }
.ww-selfhit-slipper { animation: ww-shake 0.6s ease-out both; background: radial-gradient(circle at 50% 50%, rgba(74, 163, 223, 0.25), transparent 60%); }
@keyframes ww-shake { 0%, 100% { transform: translate(0); opacity: 0; } 15% { transform: translate(-8px, 3px); opacity: 1; } 35% { transform: translate(7px, -2px); } 55% { transform: translate(-4px, 2px); } 75% { opacity: 0.6; } }
.ww-selfhit-flower { animation: ww-flower 1.8s ease-out both; }
@keyframes ww-flower { 0% { opacity: 0; } 20%, 70% { opacity: 1; } 100% { opacity: 0; } }
.ww-label.ww-far { min-width: 0; min-height: 0; padding: 2px 4px; }
.ww-far .ww-nick, .ww-far .ww-extra { display: none; }
.ww-reveal { animation: card-flip 0.5s ease both; }
@media (prefers-reduced-motion: reduce) {
    .ww-reveal { animation: none; }
    .ww-float { animation: ww-float-fade 2.2s linear both; }
    @keyframes ww-float-fade { 0%, 100% { opacity: 0; transform: translate(-50%, 0); } 15%, 80% { opacity: 1; transform: translate(-50%, 0); } }
    .ww-selfhit-slipper, .ww-selfhit-flower { animation: ww-flower 1.8s linear both; }
}
</style>
