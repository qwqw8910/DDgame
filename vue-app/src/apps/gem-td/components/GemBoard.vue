<template>
    <div ref="wrapRef" class="relative flex h-full w-full items-center justify-center overflow-hidden">
        <GemTableDecor />
        <canvas ref="canvasRef" class="relative block touch-none select-none max-sm:rounded-none rounded-sm" :class="placing ? 'cursor-crosshair' : 'cursor-default'"
            role="img" aria-label="遊戲地圖"
            @pointerdown="onPointer" @pointermove="onPointer" @pointerup="onPointer" @pointercancel="onPointer"
            @pointerleave="onPointer" @wheel.prevent="onWheel" @contextmenu.prevent="onContext" />
        <!-- 縮放：按鈕或雙指（滾輪不縮放）；放大後拖曳平移 -->
        <div class="absolute top-2 right-2 flex flex-col gap-1" role="group" aria-label="地圖縮放">
            <button class="gt-chip !min-h-10 !w-10 [@media(pointer:coarse)]:!min-h-11 [@media(pointer:coarse)]:!w-11 justify-center !px-0 text-xl font-bold" aria-label="放大地圖" title="放大" :disabled="zoom >= MAX_ZOOM" @click="controller.zoomBy(1.4)">＋</button>
            <button class="gt-chip !min-h-10 !w-10 [@media(pointer:coarse)]:!min-h-11 [@media(pointer:coarse)]:!w-11 justify-center !px-0 text-xl font-bold" aria-label="縮小地圖" title="縮小" :disabled="zoom <= 1.01" @click="controller.zoomBy(1 / 1.4)">－</button>
        </div>
        <div class="absolute right-2 bottom-2 flex flex-col items-end gap-1">
            <!-- 合作迷宮：把鏡頭拉回自己的建造者（快捷鍵 C）；跟隨 = 鏡頭一直貼著他（Shift＋C），拖曳或點小地圖就解除 -->
            <template v-if="hasMyBuilder">
                <button class="gt-chip" :aria-pressed="following" title="鏡頭持續跟著我的建造者（Shift＋C）；拖曳地圖或點小地圖就解除" @click="toggleFollow()">跟隨<span v-if="following"> ✓</span></button>
                <button class="gt-chip" title="鏡頭移到我的建造者（C）" @click="focusMine()">◎ 找到我</button>
            </template>
            <button v-if="zoom > 1.01" class="gt-chip" @click="controller.reset()">看全圖</button>
        </div>
        <!-- 放大後自己的建造者不在畫面內：貼著邊緣的箭頭（顏色是自己的玩家色），點一下就飛過去 -->
        <button v-if="marker" class="gt-builder-marker absolute z-10 flex items-center gap-1 rounded-full border-2 border-white bg-white/90 px-1.5 py-0.5 text-xs font-bold shadow-md"
            :style="{ left: `${marker.left}px`, top: `${marker.top}px`, color: marker.color, borderColor: marker.color }"
            :aria-label="`我的建造者在畫面外，約 ${marker.cells} 格`" @click="focusMine()">
            <span class="inline-block text-base leading-none" :style="{ transform: `rotate(${marker.angle}rad)` }" aria-hidden="true">➤</span>我 {{ marker.cells }}
        </button>
        <!-- 合作迷宮：小地圖（點擊或拖曳跳轉），放左下角 -->
        <GemMiniMap v-if="isCoop" class="absolute bottom-2 left-2" :view="view" :frame="frame" :colors="ownerColors" :viewport="viewport" :builders="builders" :my-id="myId" :size="miniSize" @goto="p => controller.centerOn(p.x, p.y)" />
        <!-- 多人：切換看誰的地圖（一次只畫一張，其他人的地圖不吃效能） -->
        <template v-if="!isCoop && (view.playerIds?.length ?? 0) > 1">
            <button class="gt-chip absolute top-1/2 left-2 !min-h-12 !w-10 -translate-y-1/2 justify-center !px-0 text-xl font-bold opacity-90 [@media(pointer:coarse)]:!w-11" aria-label="看上一位玩家的地圖" title="上一位玩家" @click="emit('step', -1)">‹</button>
            <button class="gt-chip absolute top-1/2 right-14 !min-h-12 !w-10 -translate-y-1/2 justify-center !px-0 text-xl font-bold opacity-90 [@media(pointer:coarse)]:!w-11" aria-label="看下一位玩家的地圖" title="下一位玩家" @click="emit('step', 1)">›</button>
        </template>
    </div>
</template>

<script setup>
// 地圖畫布：只負責畫面與輸入。座標以「格」為單位，格子中心是 (x + .5, y + .5)。
// 手機點一下先預覽、同一格再點一下才放；滑鼠直接放。按鈕或雙指縮放（滾輪不縮放），放大後拖曳平移。
import { ref, computed, watch, onMounted, onUnmounted, toRaw } from 'vue'
import { PLAYER_MARKS } from '../data/gems.js'
import { useGemViewport } from '../composables/useGemViewport.js'
import { BOARD_COLOR, createImageCache, createClothCache, createPathPreview, createFlashDrawer, createBuilderSprites, scrollSidePanel } from './board/boardShared.js'
import { createMonsterTween } from './board/monsterTween.js'
import { createJuice } from './board/juice.js'
import { createDrawGuard } from './board/drawGuard.js'
import { drawBoard, drawTowers, drawBreaches, drawWallBars } from './board/drawGrid.js'
import { drawGridMonsters } from './board/drawMonsters.js'
import { drawShots } from './board/drawFx.js'
import { drawGridOverlays } from './board/drawOverlays.js'
import GemTableDecor from './GemTableDecor.vue'
import GemMiniMap from './GemMiniMap.vue'
import { MAX_ZOOM, createCameraController, normalizePointer, normalizeWheel, screenToCell, cellSizeOf, visibleRect, offscreenMarker } from '../composables/useGemCamera.js'
import { clearFx, drawFx, hasFx } from '../composables/usePixelFx.js'
import { createPrediction, predictMove, predictJob, stopPrediction } from '../composables/useGemBuilderPrediction.js'
import { createBuilderRenderer } from './board/drawBuilders.js'

const props = defineProps({
    view: { type: Object, required: true },
    frame: { type: Object, default: null },
    catalog: { type: Object, default: null },
    myId: { type: String, default: '' },
    pendingGem: { type: Object, default: null }, // 目前要放下的甜點
    selectedId: { type: Number, default: null },
    highlightIds: { type: Array, default: () => [] }, // 合成選位置：可以選的材料塔
    builders: { type: Object, default: null }, // 合作迷宮建造者的即時快照 { builders: [{ id, x, y, p }] }
    builderMode: { type: Boolean, default: false }, // 點空格 = 叫建造者走過去；右鍵一律是移動
})
const emit = defineEmits(['cell', 'tower', 'clear', 'arm', 'step', 'move'])

const wrapRef = ref(null)
const canvasRef = ref(null)
const zoom = ref(1)
const viewSize = ref(0) // 畫布邊長（px），給小地圖決定自己多大
const miniSize = computed(() => Math.round(Math.min(148, Math.max(88, viewSize.value * 0.26))))
const viewport = ref({ x: 0, y: 0, w: 1, h: 1 }) // 目前看到的範圍（格），給小地圖畫視窗框
const hover = ref(null)
const following = ref(false) // 鏡頭持續跟著自己的建造者
const marker = ref(null) // 自己的建造者在畫面外時的邊緣箭頭 { left, top, angle, cells, color }
const canvasOffset = { x: 0, y: 0 } // 畫布在容器內的位置（箭頭用的是畫布座標）
const armed = ref(null) // 手機：第一次點選的格子
const placing = computed(() => !!props.pendingGem)
const hasMyBuilder = computed(() => !!props.view.builders?.some(b => b.id === props.myId))
// 合作迷宮：全隊共用一張圖，每座塔依擁有者上玩家色（顏色跟玩家清單的順序一致）
const isCoop = computed(() => props.view.options?.mode === 'coop')
const ownerColors = computed(() => (isCoop.value ? Object.fromEntries((props.view.playerIds ?? []).map((id, i) => [id, PLAYER_MARKS[i % PLAYER_MARKS.length]])) : null))
// 預覽中的格子交給外面（底部操作列顯示「放在這裡」）；放下一顆、或回合結束就不再預覽
watch(armed, c => emit('arm', c ? { x: c.x, y: c.y } : null))
watch(() => [props.view.phase, props.view.me?.pending?.length ?? 0, props.view.watching], () => { armed.value = null })
defineExpose({ focusMine: (follow = false) => (follow ? toggleFollow() : focusMine()), disarm: () => { armed.value = null }, panTo: (x, y) => controller.centerOn(x, y), stopPrediction: () => stopPrediction(pred), predictDemolish: t => predictBuildMine(t, 'demolish') })

let ctx = null
let size = 0
let dpr = 1
let raf = 0
let observer = null
// 畫面沒有動態（建造中、沒有特效）時只在有變化才重畫，不必每秒畫 60 次
let dirty = true
const invalidate = () => { dirty = true }

// 共用繪圖工具（components/board/boardShared.js），每個實例各自的快取
const imageOf = createImageCache(invalidate)
const clothOf = createClothCache()
const pathPreview = createPathPreview()
const drawFlash = createFlashDrawer()
const builderSprite = createBuilderSprites(imageOf)

const COLOR = BOARD_COLOR

// ── 尺寸與相機 ────────────────────────────────────────────────────
// 縮放、平移、手勢全在 useGemCamera.js（純函式）；這裡只把 DOM 事件正規化後交給它
const controller = createCameraController({
    ctx: () => ({ board: props.view.board, viewSize: size }),
    wheelZoom: true,
    onChange: syncCamera,
    onHover: (cell) => { hover.value = cell },
    onTap: ({ cell, pointerType }) => tap(cell, pointerType),
})

// 相機被「自己以外」的力量平移（拖曳、小地圖跳轉）就解除跟隨；縮放、視窗大小改變、跟隨本身不算
let internalMove = false
let lastZoom = 1
const internal = (fn) => { internalMove = true; try { fn() } finally { internalMove = false } }

function myBuilderPos() {
    const st = bst.get(props.myId)
    return st ? { x: st.x, y: st.y } : serverOfMine()
}
function focusMine() {
    const p = myBuilderPos()
    if (p) internal(() => controller.centerOn(p.x, p.y))
}
function toggleFollow() {
    if (!hasMyBuilder.value) return false
    following.value = !following.value
    if (following.value) focusMine()
    return true
}

function updateMarker(view) {
    let next = null
    const p = hasMyBuilder.value && zoom.value > 1.01 ? myBuilderPos() : null
    const m = p && offscreenMarker(controller.camera, p, view.board, size, { inset: 34, margin: 6 })
    if (m) {
        next = {
            left: Math.round(m.x + canvasOffset.x), top: Math.round(m.y + canvasOffset.y), angle: Math.round(m.angle * 100) / 100,
            cells: Math.round(m.distance), color: ownerColors.value?.[props.myId] ?? COLOR.ink,
        }
    }
    const cur = marker.value
    if (!next && !cur) return
    if (next && cur && next.left === cur.left && next.top === cur.top && next.angle === cur.angle && next.cells === cur.cells) return
    marker.value = next
}

function syncCamera() {
    if (following.value && !internalMove && controller.camera.zoom === lastZoom) following.value = false
    lastZoom = controller.camera.zoom
    zoom.value = controller.camera.zoom
    if (size && props.view.board) viewport.value = visibleRect(controller.camera, props.view.board, size)
    invalidate()
}

function resize() {
    const el = wrapRef.value
    const canvas = canvasRef.value
    if (!el || !canvas) return
    size = Math.floor(Math.min(el.clientWidth, el.clientHeight))
    viewSize.value = size
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.style.width = `${size}px`
    canvas.style.height = `${size}px`
    canvas.width = size * dpr
    canvas.height = size * dpr
    ctx = canvas.getContext('2d')
    canvasOffset.x = canvas.offsetLeft
    canvasOffset.y = canvas.offsetTop
    internal(() => controller.clamp())
    syncCamera()
}

// ── 輸入 ─────────────────────────────────────────────────────────
function onPointer(e) {
    if (e.pointerType === 'mouse' && e.button > 0) return // 右鍵走 onContext，不當成點擊
    if (e.type === 'pointerdown') canvasRef.value.setPointerCapture(e.pointerId)
    controller.handle(normalizePointer(e, canvasRef.value.getBoundingClientRect()))
}

function tap(cell, pointerType) {
    if (!cell) return
    const tower = props.view.towers.find(t => t.x === cell.x && t.y === cell.y)
    if (tower) {
        armed.value = null
        emit('tower', tower)
        return
    }
    if (!props.pendingGem) {
        if (props.builderMode) moveMine(cell.x + 0.5, cell.y + 0.5)
        emit('clear')
        return
    }
    const confirmed = pointerType === 'mouse' || (armed.value?.x === cell.x && armed.value?.y === cell.y)
    if (confirmed) {
        armed.value = null
        const mineView = props.view.builders?.find(b => b.id === props.myId)
        if (props.builderMode && mineView?.job?.type !== 'build') predictBuildMine(cell)
        emit('cell', cell.x, cell.y)
    } else {
        armed.value = cell
    }
}

// 建造者模式：右鍵 = 叫建造者走到那裡（會取消目前的工作）
function onContext(e) {
    if (!props.builderMode) return
    const r = canvasRef.value.getBoundingClientRect()
    const cell = screenToCell(controller.camera, { x: e.clientX - r.left, y: e.clientY - r.top }, props.view.board, size)
    if (cell) moveMine(cell.x + 0.5, cell.y + 0.5)
}

// ── 自己的建造者：送出指令的同一幀就開始走（預測），伺服器的快照之後接手 ──────────
// 預測的細節與放棄條件見 useGemBuilderPrediction.js；畫面上位置的唯一來源是 bst（見 drawBuilders）
const pred = createPrediction()
function serverOfMine() {
    const s = props.builders?.builders?.find(b => b.id === props.myId) ?? props.view.builders?.find(b => b.id === props.myId)
    return s ? { x: s.x, y: s.y } : null
}
function moveMine(x, y) {
    const from = bst.get(props.myId)
    if (from) predictMove(pred, from, x, y, performance.now(), serverOfMine())
    emit('move', { x, y })
}
function predictBuildMine(cell, type = 'build') {
    const from = bst.get(props.myId)
    if (from) predictJob(pred, from, cell, props.catalog?.coop?.buildRange ?? 3, type, performance.now(), serverOfMine())
}

// 滑鼠在浮動的左欄或右欄上時滾輪只捲那一欄；在地圖上時：
// 合作迷宮的大地圖用滾輪縮放，其他模式滾輪不縮放（縮放用按鈕或雙指）
function onWheel(e) {
    if (scrollSidePanel(e, canvasRef.value)) return
    if (isCoop.value) controller.handle(normalizeWheel(e, canvasRef.value.getBoundingClientRect()))
}

// ── 伺服器幀（5 幀 / 秒）──────────────────────────────────────────
const reducedMotion = useGemViewport().prefersReducedMotion.value // 進頁時的偏好（matchMedia 集中在 useGemViewport）
const tween = createMonsterTween()
const juice = createJuice(reducedMotion) // 打擊感：閃白、暴擊數字、震動、退場、技能特效
const shots = []

watch(() => props.frame, (frame) => {
    if (!frame) {
        tween.reset()
        shots.length = 0
        juice.resetJuice()
        clearFx()
        return
    }
    juice.watchSkills(frame.sk)
    const now = performance.now()
    tween.push(new Map(frame.m.map(([id, type, x, y, hp, flags]) => [id, { type, x: x / 10, y: y / 10, hp, flags }])), now)

    // 消失的蟲子：離出口夠遠就是被打死的，放爆點（走到出口的不算）
    const view = toRaw(props.view)
    const end = view.board?.end
    let bursts = 0
    for (const [id, m] of tween.prev) {
        if (tween.cur.has(id)) continue
        juice.flashes.delete(id)
        tween.facing.delete(id)
        const reachedEnd = end && Math.hypot(m.x - end.x, m.y - end.y) <= 1.5
        if (!reachedEnd) bursts = juice.monsterDied(toRaw(props.catalog)?.monsters?.[m.type]?.id ?? 'normal', m, now, bursts)
        else juice.shake(0.22) // 蟲子搬走蛋糕
    }

    const towers = new Map(view.towers.map(t => [t.id, t]))
    for (const [towerId, monsterId, crit, dealt] of frame.s) {
        const tower = towers.get(towerId)
        if (!tower) continue
        shots.push({ tower, monsterId, born: now })
        // 這一幀就被打死的蟲子已不在 cur，退回用上一幀的位置
        const target = tween.cur.get(monsterId) ?? tween.prev.get(monsterId)
        if (target) juice.hit(monsterId, target, tower, crit, dealt, now)
    }
}, { flush: 'sync' })

// ── 建造者與施工中的工作：繪製與動畫狀態在 board/drawBuilders.js ─────────────
const builderRenderer = createBuilderRenderer({ builderSprite, reducedMotion })
const bst = builderRenderer.bst // 建造者 id → 畫面位置與動畫狀態（鏡頭跟隨、預測起點也讀這裡）
function drawBuilders(view, cell, now, dt) {
    builderRenderer.draw(ctx, {
        view, cell, now, dt, zoom: zoom.value, liveList: props.builders?.builders,
        catalog: props.catalog, myId: props.myId, ownerColors: ownerColors.value, pred,
    })
}

let lastDraw = 0

// 繪圖出錯時：補間歸零、下一幀重畫，不讓錯誤每幀重複發生（最多 5 秒記一次 log）
const guardDraw = createDrawGuard(() => { tween.reset(); dirty = true })
function draw(now) {
    raf = requestAnimationFrame(draw)
    guardDraw(() => drawFrame(now), now)
}

function drawFrame(now) {
    const dt = Math.min(0.05, (now - (lastDraw || now)) / 1000)
    lastDraw = now
    // view / catalog 是深層響應式（readonly reactive）；每幀繪製不需要追蹤，
    // 直接讀原始物件，省掉幾千次 Proxy 存取
    const view = toRaw(props.view)
    const catalog = toRaw(props.catalog)
    if (!ctx || !size || !view?.board) return
    const animating = view.phase === 'wave' || shots.length > 0 || hasFx() || juice.active()
        || view.towers.some(t => t.fresh && t.owner === props.myId) // 剛放下的塔外框會閃
        || !!view.builders?.length // 建造者會浮動、走動
        || !!view.breaches?.length // 突破點的紅框會閃
    if (!animating && !dirty) return
    dirty = false
    // 量測用（預設關閉）：瀏覽器 console 設 window.__gtPerf = [] 就會記每幀 [繪製毫秒, 蟲數, 塔數, 時間, 各段毫秒]
    const perf = window.__gtPerf
    const perfStart = perf ? performance.now() : 0
    const laps = perf ? [] : null
    let lapAt = perfStart
    const lap = () => { if (laps) { const t = performance.now(); laps.push(+(t - lapAt).toFixed(2)); lapAt = t } }
    const cell = cellSizeOf(view.board, size)
    // 跟隨：先把相機往自己的建造者靠近一步，這一幀就用新的位置畫（用上一幀的畫面位置，差一幀看不出來）
    if (following.value) {
        const p = myBuilderPos()
        if (p) internal(() => controller.followToward(p, 1 - Math.exp(-dt * 10)))
    }
    const cam = controller.camera

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size, size)
    juice.stepShake(cell, dt) // 震動
    ctx.setTransform(dpr * cam.zoom, 0, 0, dpr * cam.zoom, dpr * (cam.panX + juice.offset.x), dpr * (cam.panY + juice.offset.y))

    drawBoard(ctx, view, cell, imageOf, clothOf)
    lap()
    drawTowers(ctx, view, catalog, cell, now, zoom.value, ownerColors.value, props.myId, imageOf)
    lap()
    drawBreaches(ctx, view, cell, now, reducedMotion)
    drawBuilders(view, cell, now, dt)
    updateMarker(view)
    lap()
    drawShots(ctx, shots, tween, now, cell, 0.5, Math.max(1, cell * 0.09))
    lap()
    drawGridMonsters(ctx, tween, catalog, cell, now, imageOf, drawFlash, juice.flashes, reducedMotion)
    drawWallBars(ctx, props.frame?.w, cell, zoom.value)
    lap()
    juice.drawGhosts(ctx, imageOf, cell, now)
    lap()
    drawFx(ctx, cell, dt)
    lap()
    juice.drawPops(ctx, cell, now)
    juice.drawSkillFx(ctx, size, now)
    lap()
    drawGridOverlays(ctx, view, catalog, cell, imageOf, pathPreview, props.highlightIds, props.selectedId, props.pendingGem, armed.value ?? hover.value, size / zoom.value - cell * 6)
    lap()
    if (perf) perf.push([performance.now() - perfStart, tween.cur.size, view.towers.length, now, laps])
}

watch(() => props.pendingGem, () => { armed.value = null })
watch([() => props.view, () => props.selectedId, () => props.highlightIds, () => props.pendingGem, () => props.catalog, hover, armed, zoom], invalidate)
watch(() => [props.view.board?.width, props.view.board?.height], () => { controller.clamp(); syncCamera() })

onMounted(() => {
    resize()
    observer = new ResizeObserver(resize)
    observer.observe(wrapRef.value)
    raf = requestAnimationFrame(draw)
})

onUnmounted(() => {
    cancelAnimationFrame(raf)
    observer?.disconnect()
})
</script>
