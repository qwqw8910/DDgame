<template>
    <!--
      步步為營棋盤（SVG）。座標單位：格 60、溝 14、外圍 26（見 data/constants.js）。
      移動：輪到自己時，伺服器下發的 legalMoves 亮起圓點，點擊即走（前端不重寫跳棋規則）。
      放擋板：切到「放擋板」模式後，滑鼠移動顯示半透明預覽、點擊確認；
              觸控「點一下預覽、再點同一處確認」；鍵盤方向鍵移動預覽、Enter 確認、R 旋轉、W 切換模式。
      擋板重疊只做樂觀預覽（變灰）；堵死路徑由伺服器裁決，被拒時 denied 會讓該位置閃紅。
    -->
    <svg ref="svgEl" :viewBox="`0 0 ${BOARD_SIZE} ${BOARD_SIZE}`" role="group"
        :aria-label="`步步為營棋盤，${N} × ${N} 格`"
        class="mx-auto block h-auto w-full max-w-[560px] max-h-[calc(100dvh-24rem)] max-lg:max-h-none select-none touch-manipulation">
        <!-- 各自的目標邊 -->
        <rect v-for="g in goalBars" :key="g.seat" v-bind="g.rect" rx="3" :class="g.cls" />

        <!-- 格子 -->
        <rect v-for="c in cells" :key="c.i" :x="c.x" :y="c.y" :width="CELL" :height="CELL" rx="8"
            class="fill-fill" />

        <!-- 最後一步 -->
        <rect v-if="lastWall" v-bind="lastWall.rect" rx="7" :class="lastWall.cls" stroke-width="10" fill="none" />
        <template v-if="lastMove">
            <rect :x="lastMove.from.x" :y="lastMove.from.y" :width="CELL" :height="CELL" rx="8" :class="lastMove.cls" />
        </template>

        <!-- 擋板 -->
        <rect v-for="w in wallList" :key="w.key" v-bind="w.rect" rx="5" :class="[w.cls, w.fresh ? 'qd-drop' : '']" />

        <!-- 預覽／被拒的擋板 -->
        <rect v-if="denyRect" v-bind="denyRect" rx="5" class="fill-danger-ink qd-flash" />
        <rect v-if="previewRect" v-bind="previewRect.rect" rx="5" :class="previewRect.cls"
            :stroke-width="candidateOk ? 0 : 2" :stroke-dasharray="candidateOk ? undefined : '5 4'" />

        <!-- 棋子 -->
        <g v-for="p in pawnList" :key="p.seat" class="qd-pawn" :style="{ transform: `translate(${p.x}px, ${p.y}px)` }">
            <circle :cx="CELL / 2" :cy="CELL / 2" r="21" :class="p.fillCls" />
            <circle v-if="p.last" :cx="CELL / 2" :cy="CELL / 2" r="26" fill="none" stroke-width="4" :class="p.glowCls" />
            <text :x="CELL / 2" :y="CELL / 2" text-anchor="middle" dominant-baseline="central" font-size="24"
                :class="['font-display', p.textCls]" aria-hidden="true">{{ p.initial }}</text>
        </g>

        <!-- 合法落點（移動模式） -->
        <g v-for="m in moveTargets" :key="m.i" class="qd-target" role="button" tabindex="0"
            :aria-label="`走到第 ${m.r + 1} 排第 ${m.c + 1} 格`"
            @click="pickMove(m.i)" @keydown.enter.prevent="pickMove(m.i)" @keydown.space.prevent="pickMove(m.i)">
            <rect :x="m.x" :y="m.y" :width="CELL" :height="CELL" rx="8" fill="transparent" class="qd-target-hit" />
            <circle :cx="m.x + CELL / 2" :cy="m.y + CELL / 2" r="11" :class="myStyle.dot" />
        </g>

        <!-- 放擋板模式：整張盤面吃指標事件 -->
        <rect v-if="wallMode" :x="0" :y="0" :width="BOARD_SIZE" :height="BOARD_SIZE" fill="transparent"
            class="cursor-crosshair" @pointermove="onHover" @pointerleave="hover = null" @click="onWallClick" />
    </svg>
</template>

<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { confirmState } from '@/shared/composables/useConfirm.js'
import {
    N, W, CELL, BOARD_SIZE, SEAT_STYLES, cellPos, cellOf, wallRect, nearestWall, goalBar, wallOverlaps,
} from '../data/constants.js'

const props = defineProps({
    pawns: { type: Array, required: true },
    hWalls: { type: Array, required: true },
    vWalls: { type: Array, required: true },
    goals: { type: Array, required: true },
    active: { type: Array, default: () => [] },
    wallsLeft: { type: Array, default: () => [] },
    legalMoves: { type: Array, default: () => [] },
    last: { type: Object, default: null },
    mySeat: { type: Number, default: -1 },
    // 輪到我、遊戲進行中才可操作
    canMove: { type: Boolean, default: false },
    // 'move' | 'wall'；由父層持有，鍵盤 W 會透過 update:mode 切換
    mode: { type: String, default: 'move' },
    // 'h' | 'v'
    orient: { type: String, default: 'h' },
    // 各座位暱稱首字
    initials: { type: Array, default: () => [] },
    // 伺服器判「會堵死路」而被拒的擋板：{ r, c, o, t }（t 變動就重新閃一次）
    denied: { type: Object, default: null },
})
const emit = defineEmits(['move', 'wall', 'deny', 'update:mode', 'update:orient'])

const svgEl = ref(null)
const hover = ref(null)     // 滑鼠游標下的擋板位置
const pending = ref(null)   // 觸控／鍵盤已選但還沒確認的擋板位置

const seatStyle = seat => SEAT_STYLES[seat] ?? SEAT_STYLES[0]
const myStyle = computed(() => seatStyle(props.mySeat))
const wallMode = computed(() => props.canMove && props.mode === 'wall')

const cells = computed(() => Array.from({ length: N * N }, (_, i) => ({ i, ...cellPos(Math.floor(i / N), i % N) })))

const goalBars = computed(() => props.goals
    .map((side, seat) => ({ seat, rect: goalBar(side), cls: seatStyle(seat).dot }))
    .filter(g => props.active[g.seat] !== false))

const wallList = computed(() => {
    const out = []
    const lw = props.last?.type === 'wall' ? props.last.wall : null
    for (const [o, arr] of [['h', props.hWalls], ['v', props.vWalls]]) {
        arr.forEach((owner, i) => {
            if (owner === -1) return
            const r = Math.floor(i / W)
            const c = i % W
            out.push({
                key: `${o}${i}`,
                rect: wallRect(o, r, c),
                cls: seatStyle(owner).fill,
                fresh: !!lw && lw.o === o && lw.r === r && lw.c === c,
            })
        })
    }
    return out
})

const lastWall = computed(() => {
    const l = props.last
    if (l?.type !== 'wall') return null
    return { rect: wallRect(l.wall.o, l.wall.r, l.wall.c), cls: seatStyle(l.seat).glow }
})
const lastMove = computed(() => {
    const l = props.last
    if (l?.type !== 'move') return null
    const f = cellOf(l.from)
    return { from: cellPos(f.r, f.c), cls: seatStyle(l.seat).soft }
})

const pawnList = computed(() => props.pawns.map((p, seat) => {
    if (!p) return null
    const pos = cellPos(p.r, p.c)
    const st = seatStyle(seat)
    return {
        seat, x: pos.x, y: pos.y, fillCls: st.fill, textCls: st.text, glowCls: st.glow,
        initial: props.initials[seat] ?? '',
        last: props.last?.type === 'move' && props.last.seat === seat,
    }
}).filter(Boolean))

const moveTargets = computed(() => {
    if (!props.canMove || props.mode !== 'move') return []
    return props.legalMoves.map((i) => {
        const { r, c } = cellOf(i)
        return { i, r, c, ...cellPos(r, c) }
    })
})

// ── 擋板預覽 ───────────────────────────────────────────────────
const candidate = computed(() => (wallMode.value ? (pending.value ?? hover.value) : null))
const candidateOk = computed(() => {
    const w = candidate.value
    if (!w) return false
    return (props.wallsLeft[props.mySeat] ?? 0) > 0 && !wallOverlaps(props.hWalls, props.vWalls, props.orient, w.r, w.c)
})
const previewRect = computed(() => {
    const w = candidate.value
    if (!w) return null
    return {
        rect: wallRect(props.orient, w.r, w.c),
        cls: candidateOk.value ? `${myStyle.value.fill} opacity-70` : 'fill-transparent stroke-danger-ink',
    }
})
const denyRect = computed(() => (props.denied ? wallRect(props.denied.o, props.denied.r, props.denied.c) : null))

// 指標位置 → 棋盤座標 → 最近的擋板交點
function wallAt(e) {
    const svg = svgEl.value
    if (!svg) return null
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM().inverse())
    return nearestWall(p.x, p.y)
}

function onHover(e) {
    if (e.pointerType === 'mouse') hover.value = wallAt(e)
}

function onWallClick(e) {
    const w = wallAt(e)
    if (!w) return
    const touch = e.pointerType && e.pointerType !== 'mouse'
    if (touch) {
        // 觸控：第一下預覽，再點同一處才確認（避免誤放）
        const p = pending.value
        if (p && p.r === w.r && p.c === w.c) return submitWall(w)
        pending.value = w
        return
    }
    hover.value = w
    submitWall(w)
}

const wallOk = w => (props.wallsLeft[props.mySeat] ?? 0) > 0 && !wallOverlaps(props.hWalls, props.vWalls, props.orient, w.r, w.c)

// 重疊或沒板了：在前端就擋下並提示，不送伺服器；堵路與否由伺服器裁決
function submitWall(w) {
    if (!w) return
    if (!wallOk(w)) { emit('deny'); return }
    pending.value = null
    emit('wall', { r: w.r, c: w.c, o: props.orient })
}

function pickMove(i) {
    if (props.canMove && props.legalMoves.includes(i)) emit('move', i)
}

// ── 鍵盤 ───────────────────────────────────────────────────────
const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }

function onKey(e) {
    // 確認視窗開著時，按鍵是給視窗的，不能走子或放擋板
    if (!props.canMove || confirmState.value.open || e.ctrlKey || e.metaKey || e.altKey) return
    const tag = e.target?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key

    if (key === 'w') { emit('update:mode', props.mode === 'wall' ? 'move' : 'wall'); return }
    if (key === 'r' && props.mode === 'wall') { emit('update:orient', props.orient === 'h' ? 'v' : 'h'); return }

    const d = ARROWS[key]
    if (props.mode === 'wall') {
        if (d) {
            e.preventDefault()
            const cur = pending.value ?? { r: 3, c: 3 }
            const next = pending.value
                ? { r: Math.min(W - 1, Math.max(0, cur.r + d[0])), c: Math.min(W - 1, Math.max(0, cur.c + d[1])) }
                : cur
            pending.value = next
        } else if (key === 'Enter' && pending.value && e.target?.closest?.('[role="button"]') == null) {
            e.preventDefault()
            submitWall(pending.value)
        }
        return
    }
    if (!d) return
    // 移動模式：方向鍵走「正對那一格」（含直跳）；側跳用 Tab 聚焦後 Enter
    const me = props.pawns[props.mySeat]
    if (!me) return
    const target = props.legalMoves.find((i) => {
        const { r, c } = cellOf(i)
        const dr = r - me.r
        const dc = c - me.c
        return d[0] !== 0 ? dc === 0 && Math.sign(dr) === d[0] : dr === 0 && Math.sign(dc) === d[1]
    })
    if (target !== undefined) { e.preventDefault(); pickMove(target) }
}

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))

// 換人、換模式、換方向時清掉還沒確認的預覽
watch([() => props.mode, () => props.orient, () => props.canMove, () => props.last], () => {
    pending.value = null
    hover.value = null
})
</script>

<style scoped>
.qd-pawn { transition: transform 180ms var(--ease-soft); }
.qd-target { outline: none; cursor: pointer; }
.qd-target:hover .qd-target-hit { fill: var(--color-hairline); }
.qd-target:focus-visible .qd-target-hit { stroke: var(--color-brand); stroke-width: 3; }

/* 擋板落下：從放大淡入到定位；被拒：紅色閃一下。只動 transform / opacity */
.qd-drop { transform-box: fill-box; transform-origin: center; animation: qd-drop 240ms var(--ease-soft) both; }
@keyframes qd-drop { from { transform: scale(1.35); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.qd-flash { animation: qd-flash 900ms ease-out both; }
@keyframes qd-flash { 0% { opacity: 0.95; } 100% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
    .qd-pawn { transition: none; }
    .qd-drop { animation: none; }
}
</style>
