<template>
    <div ref="wrapRef" class="relative h-full w-full overflow-hidden">
        <!-- 背景層：桌面擺設與烤盤陰影，鏡頭不動就不重畫 -->
        <canvas ref="bgRef" class="pointer-events-none absolute top-0 left-0" aria-hidden="true" />
        <canvas ref="canvasRef" class="relative block touch-none select-none"
            :class="spaceDown ? 'cursor-grab' : placing ? 'cursor-crosshair' : 'cursor-default'"
            role="img" aria-label="環形接力地圖：多個區域排成一圈，蟲群沿外環輸送帶傳給下一區"
            @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp"
            @pointerleave="hover = null" @wheel.prevent="onWheel" @dblclick="onDblClick" />
        <!-- 浮動按鈕放在「沒被面板蓋住」的那塊裡 -->
        <div class="pointer-events-none absolute [&>*]:pointer-events-auto" :style="frameStyle">
        <!-- 視角：縮放、整圈、顯示路線。電腦版另有 Shift＋滾輪平移（滾輪不縮放）、左鍵拖拉、空白鍵拖拉、F、雙擊聚焦 -->
        <div class="absolute top-2 right-2 flex flex-col gap-1" role="group" aria-label="地圖視角">
            <button class="gt-chip !min-h-10 !w-10 [@media(pointer:coarse)]:!min-h-11 [@media(pointer:coarse)]:!w-11 justify-center !px-0 text-xl font-bold" aria-label="放大地圖" title="放大" @click="cam.zoomBy(1.4)">＋</button>
            <button class="gt-chip !min-h-10 !w-10 [@media(pointer:coarse)]:!min-h-11 [@media(pointer:coarse)]:!w-11 justify-center !px-0 text-xl font-bold" aria-label="縮小地圖" title="縮小" @click="cam.zoomBy(1 / 1.4)">－</button>
        </div>
        <!-- 左右逛每一區：玩家橫排，拖拉、Shift＋滾輪、兩側按鈕都能移動 -->
        <!-- 手機：頂部一排區域按鈕（點一下跳過去），也可以左右滑動，放開會吸附到最近的一區 -->
        <div v-if="zoneChips.length > 1" class="absolute top-2 right-14 left-2 hidden gap-1 overflow-x-auto max-sm:flex" role="group" aria-label="切換區域">
            <button v-for="c in zoneChips" :key="c.id" class="gt-chip shrink-0 !min-h-10 justify-center !px-3" :class="c.on && 'gt-chip--on'" :style="{ borderColor: c.color }" :aria-pressed="c.on" @click="jumpZone(c.index)">{{ c.label }}</button>
        </div>
        <button class="gt-chip max-sm:hidden absolute top-1/2 left-2 !min-h-12 !w-10 -translate-y-1/2 justify-center !px-0 text-xl font-bold opacity-90 [@media(pointer:coarse)]:!w-11" aria-label="看上一區" title="上一區" @click="stepZone(-1)">‹</button>
        <button class="gt-chip max-sm:hidden absolute top-1/2 right-14 !min-h-12 !w-10 -translate-y-1/2 justify-center !px-0 text-xl font-bold opacity-90 [@media(pointer:coarse)]:!w-11" aria-label="看下一區" title="下一區" @click="stepZone(1)">›</button>
        <div class="absolute bottom-2 left-2 flex flex-wrap gap-1">
            <button class="gt-chip" :title="keys ? '整排視角（F）' : '整排視角'" aria-keyshortcuts="F" @click="cam.fit(true)">全部<kbd v-if="keys" class="gt-kbd ml-1.5 max-sm:hidden" aria-hidden="true">F</kbd></button>
            <button class="gt-chip" :class="showRoutes && 'gt-chip--on'" :aria-pressed="showRoutes" @click="showRoutes = !showRoutes">路線</button>
            <button v-if="hasBoss" class="gt-chip" :class="follow && 'gt-chip--on'" :aria-pressed="follow" title="鏡頭跟著首領移動；拖拉或縮放地圖會暫停，再按一次恢復" @click="toggleFollow">聚焦首領</button>
        </div>
        </div>
    </div>
</template>

<script setup>
// 環形接力的整圈地圖：單一 <canvas>，世界座標以「格」為單位（環心是原點），相機 = 縮放 + 平移。
// 每區的地板、牆、塔畫在各自的離屏 canvas，該區有變動才重畫；每幀只畫蟲、輸送帶與特效，畫面外的區域跳過。
// 縮放 < 0.4（1.0 = 單一區域剛好塞滿畫面）改成簡化顯示：每組蟲一個帶數量的圓點、不畫格線、區域上方顯示大字區號。
// 相機在 useRingCamera.js、輸入在 useRingInput.js、繪圖在 board/。
import { ref, computed, watch, onMounted, onUnmounted, toRaw } from 'vue'
import { zoneLabels, ZONE_COLORS } from '../data/gems.js'
import { useGemViewport } from '../composables/useGemViewport.js'
import { createImageCache, createClothCache, createPathPreview } from './board/boardShared.js'
import { createMonsterTween } from './board/monsterTween.js'
import { createDrawGuard } from './board/drawGuard.js'
import { createZoneStore, drawRingZones } from './board/drawRingZones.js'
import { createRingBackground } from './board/drawRingTable.js'
import { drawRingOverlays } from './board/drawOverlays.js'
import { drawRingMonsters, drawRingMonstersSimple } from './board/drawMonsters.js'
import { drawShots, drawRingGhosts, drawRingFx } from './board/drawFx.js'
import { useRingCamera } from '../composables/useRingCamera.js'
import { useRingInput } from '../composables/useRingInput.js'

const props = defineProps({
    view: { type: Object, required: true },
    frame: { type: Object, default: null },
    catalog: { type: Object, default: null },
    myId: { type: String, default: '' }, // 目前操作的區（單一真人時是正在看的那區）
    pendingGem: { type: Object, default: null },
    selectedId: { type: Number, default: null },
    highlightIds: { type: Array, default: () => [] }, // 合成選位置：可以選的材料塔
    keys: { type: Boolean, default: false },
})
const emit = defineEmits(['cell', 'tower', 'clear', 'arm', 'zone', 'camera'])

const wrapRef = ref(null)
const canvasRef = ref(null)
const bgRef = ref(null)
const hover = ref(null) // { zone, x, y }
const armed = ref(null) // 觸控：第一次點選的格子 { x, y }（在操作中的那一區）
const showRoutes = ref(true) // 預設打開路線：一眼看出每區的蟲怎麼走
const follow = ref(false) // 鏡頭跟著首領
const uiInset = ref({ l: 0, r: 0, t: 0, b: 0 }) // 被面板蓋住的邊（給浮動按鈕用）
const frameStyle = computed(() => ({ left: `${uiInset.value.l}px`, right: `${uiInset.value.r}px`, top: `${uiInset.value.t}px`, bottom: `${uiInset.value.b}px` }))
const hasBoss = ref(false) // 場上有首領（或傷害測試的巨獸）
const spaceDown = ref(false)
const placing = computed(() => !!props.pendingGem)

watch(armed, c => emit('arm', c ? { x: c.x, y: c.y } : null))
watch(() => [props.view.phase, props.view.me?.pending?.length ?? 0, props.view.watching], () => { armed.value = null })
watch(() => props.pendingGem, () => { armed.value = null })
defineExpose({
    disarm: () => { armed.value = null },
    fit: () => cam.fit(true),
    focusZone: (i) => { follow.value = false; cam.focusZone(i) },
    panTo: (x, y) => { follow.value = false; cam.animateTo(Math.max(cam.scale, cam.zoneScale() * 0.5), x, y, 350) },
})

const SIMPLE_BELOW = 0.4 // 縮放低於這個值改簡化顯示
const reducedMotion = useGemViewport().prefersReducedMotion.value // 進頁時的偏好（matchMedia 集中在 useGemViewport）
// 每區的短標籤（暱稱前兩字）；暱稱不常變，每次視圖更新才重算
let labels = []
watch(() => props.view, () => { labels = zoneLabels(toRaw(props.view)) }, { immediate: true })
const labelOf = i => labels[i] ?? `P${i + 1}`
const zoneColor = i => props.catalog?.relay?.colors?.[i] ?? ZONE_COLORS[i % ZONE_COLORS.length]

let ctx = null
let bgCtx = null // 背景層（桌面擺設＋烤盤），只在鏡頭或排版變了才重畫
let dpr = 1
let raf = 0
let observer = null
let dirty = true
const invalidate = () => { dirty = true }

const relay = () => toRaw(props.view).relay
const layout = () => relay()?.layout
const watchIndex = () => relay()?.watchZone ?? 0
const catalogRaw = () => toRaw(props.catalog)

const cam = useRingCamera({ layout, follow, uiInset, reducedMotion, invalidate })
const { onDown, onMove, onUp, onDblClick, onWheel, jumpZone, stepZone, toggleFollow } = useRingInput({
    canvasRef, cam, relay, watchIndex, follow, hover, armed, spaceDown, props, emit, invalidate,
})
const zoneChips = computed(() => {
    const names = zoneLabels(props.view)
    return (props.view.relay?.zones ?? []).map((z, i) => ({ id: z.id, index: i, label: names[i], color: zoneColor(i), on: z.id === props.view.watching }))
})

// 圖片載入完成要讓各區的離屏畫布重畫，所以多記一個版本號
let imageVersion = 0
const imageOf = createImageCache(() => { imageVersion++; invalidate() })
const pathPreview = createPathPreview()
const zoneStore = createZoneStore(imageOf, createClothCache())
const background = createRingBackground()
const ring = { imageOf, zoneColor, labelOf } // 傳給繪圖函式

function syncZones() {
    const r = relay()
    if (!r) return
    zoneStore.sync(r, toRaw(props.catalog)?.mastery?.kills, imageVersion)
    invalidate()
}

// ── 尺寸 ─────────────────────────────────────────────────────────
let fitted = false
function resize() {
    const el = wrapRef.value
    const canvas = canvasRef.value
    if (!el || !canvas) return
    const oldCx = cam.cw ? cam.center().x : null
    const oldCy = cam.ch ? cam.center().y : null
    cam.cw = Math.max(1, Math.floor(el.clientWidth))
    cam.ch = Math.max(1, Math.floor(el.clientHeight))
    cam.measureInsets(el)
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.style.width = `${cam.cw}px`
    canvas.style.height = `${cam.ch}px`
    canvas.width = cam.cw * dpr
    canvas.height = cam.ch * dpr
    ctx = canvas.getContext('2d')
    const bg = bgRef.value
    if (bg) {
        bg.style.width = `${cam.cw}px`
        bg.style.height = `${cam.ch}px`
        bg.width = cam.cw * dpr
        bg.height = cam.ch * dpr
        bgCtx = bg.getContext('2d')
        background.reset()
    }
    if (layout() && (!fitted || oldCx === null)) { cam.focusZone(watchIndex(), false); fitted = true } else if (oldCx !== null) cam.setCamera(cam.scale, oldCx, oldCy)
    invalidate()
}

// ── 伺服器幀（5 幀 / 秒）──────────────────────────────────────────
const tween = createMonsterTween()
const shots = []
const fx = [] // { kind, zone, text, born }
const ghosts = [] // { x, y, born, type, from }

watch(() => props.frame, (frame) => {
    if (!frame || !frame.ring) {
        hasBoss.value = false
        tween.reset()
        shots.length = 0
        fx.length = 0
        ghosts.length = 0
        invalidate()
        return
    }
    const now = performance.now()
    tween.push(new Map(frame.m.map(([id, type, x, y, hp, flags, born, relieved, zone]) => [id, { type, x: x / 10, y: y / 10, hp, flags, born, relieved, zone }])), now)

    const bossNow = frame.m.some(row => catalogRaw()?.monsters?.[row[1]]?.boss)
    if (bossNow && !hasBoss.value) follow.value = !!toRaw(props.view).nextWave?.test // 傷害測試預設聚焦巨獸；一般首領手動開
    if (hasBoss.value !== bossNow) hasBoss.value = bossNow
    if (!bossNow) follow.value = false

    // 消失的蟲：不在出口附近就是被打死的，放一個淡出的小爆點
    const l = layout()
    if (l && !reducedMotion) {
        for (const [id, m] of tween.prev) {
            if (tween.cur.has(id)) continue
            tween.facing.delete(id)
            const nearExit = l.zones.some(z => Math.hypot(m.x - (z.origin.x + toRaw(props.view).board.end.x + 0.5), m.y - (z.origin.y + toRaw(props.view).board.end.y + 0.5)) < 2.5)
            if (!nearExit) {
                if (ghosts.length > 40) ghosts.shift()
                ghosts.push({ x: m.x, y: m.y, born: now, type: m.type, from: m.born })
            }
        }
    }
    for (const [towerId, monsterId] of frame.s) {
        const tower = zoneStore.towers.get(towerId)
        if (tower) shots.push({ tower, monsterId, born: now })
    }
    for (const [kind, zone, value] of frame.e ?? []) fx.push({ kind, zone, text: kind === 1 ? `−${value}` : '', born: now })
}, { flush: 'sync' })

// ── 繪製 ─────────────────────────────────────────────────────────
// 鏡頭跟著首領（用補間後的位置）
function followBoss(now) {
    if (!follow.value || cam.anim) return
    const types = catalogRaw()?.monsters ?? []
    const t = tween.progress(now)
    for (const [id, m] of tween.cur) {
        if (types[m.type]?.boss) { cam.followToward(tween.pos(id, m, t)); return }
    }
}

// 繪圖出錯時：補間歸零、下一幀重畫，不讓錯誤每幀重複發生（最多 5 秒記一次 log）
const guardDraw = createDrawGuard(() => { tween.reset(); dirty = true })
function draw(now) {
    raf = requestAnimationFrame(draw)
    guardDraw(() => drawFrame(now), now)
}

function drawFrame(now) {
    const view = toRaw(props.view)
    const l = view?.relay?.layout
    if (!ctx || !cam.cw || !l) return
    const animating = view.phase === 'wave' || !!cam.anim || shots.length > 0 || fx.length > 0 || ghosts.length > 0
    if (!animating && !dirty) return
    dirty = false
    cam.stepAnim(now)
    followBoss(now)
    const seen = cam.changedViewport(now)
    if (seen) emit('camera', seen)
    background.draw(bgCtx, l, cam, dpr)
    const catalog = catalogRaw()
    const simple = cam.zoomLevel() < SIMPLE_BELOW
    const { scale } = cam

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cam.cw, cam.ch) // 桌面由外層 CSS 畫（木紋＋暗角）
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -dpr * scale * cam.x, -dpr * scale * cam.y)

    drawRingZones(ctx, zoneStore, view, l, simple, cam, watchIndex(), showRoutes.value, ring)
    const origin = simple ? null : l.zones[watchIndex()]?.origin
    if (origin) drawRingOverlays(ctx, view, catalog, origin, scale, imageOf, pathPreview, props.highlightIds, props.selectedId, props.pendingGem, armed.value ?? hover.value)
    if (scale < 8) shots.length = 0 // 太遠看不到射擊線
    else drawShots(ctx, shots, tween, now, 1, 0, Math.max(1.5 / scale, 0.09), cam.visible)
    if (simple) drawRingMonstersSimple(ctx, tween, now, scale, zoneColor)
    else drawRingMonsters(ctx, tween, catalog, now, cam, ring)
    drawRingGhosts(ctx, ghosts, now, scale, zoneColor)
    drawRingFx(ctx, fx, l, view.board, now, scale, zoneColor)
}

// 伺服器推新的視圖：重算每區的塔；整圈排版變了（區域數改變）就重新取景
let layoutKey = ''
watch(() => props.view, () => {
    const l = layout()
    if (!l) return
    const key = `${l.zones.length}`
    syncZones()
    if (key !== layoutKey) {
        layoutKey = key
        fitted = false
        if (cam.cw) { cam.focusZone(watchIndex(), false); fitted = true }
    }
}, { immediate: true })
// 看的區換了：已經放大就順便把鏡頭移過去
watch(() => props.view.watching, () => {
    const i = watchIndex()
    if (cam.cw && cam.zoomLevel() >= SIMPLE_BELOW && !cam.anim && !follow.value) cam.focusZone(i)
    invalidate()
})
watch([() => props.selectedId, () => props.highlightIds, () => props.pendingGem, () => props.catalog, hover, armed, showRoutes, follow], invalidate)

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
