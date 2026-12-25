<template>
    <!-- 我的推理（推理板＋筆記）：內容只存在自己的瀏覽器（localStorage），不會送到伺服器 -->
    <!-- 手機：從底部滑出 -->
    <DialogRoot v-if="sheet" v-model:open="open">
        <DialogPortal>
            <DialogOverlay class="sm-sheet-overlay fixed inset-0 z-40 bg-black/60" />
            <DialogContent :aria-describedby="undefined"
                class="sm-sheet fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[85dvh] max-w-3xl flex-col rounded-t-tile bg-raised pb-[env(safe-area-inset-bottom)] font-text text-ink shadow-[0_-8px_30px_rgb(0_0_0/0.45)] outline-none">
                <header class="flex shrink-0 items-center gap-3 border-b border-hairline py-2 pr-2 pl-4">
                    <DialogTitle class="m-0 flex-1 font-text text-lg font-semibold text-ink">我的推理</DialogTitle>
                    <span class="text-sm text-ink-faint">只有你看得到</span>
                    <SmTimer :ends-at="view.endsAt" />
                    <DialogClose aria-label="關閉"
                        class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-ink-muted hover:bg-fill hover:text-ink focus-visible:outline-2 focus-visible:outline-brand">
                        <RoomIcon name="close" />
                    </DialogClose>
                </header>
                <SmNotebook v-model:text="text" v-model:tab="tab" :view="view" :my-id="myId" />
            </DialogContent>
        </DialogPortal>
    </DialogRoot>

    <!-- 電腦：浮動視窗，抓標題列拖曳、右下角拉大小，可以邊看線索邊勾 -->
    <Teleport v-else to="body">
        <section v-if="open" ref="panel" role="dialog" aria-labelledby="sm-notes-title"
            class="fixed z-40 flex min-h-48 min-w-80 flex-col overflow-hidden rounded-tile bg-raised shadow-[0_12px_40px_rgb(0_0_0/0.22)] ring-1 ring-hairline [resize:both]"
            :style="{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${size.w}px`, height: `${size.h}px` }">
            <!-- 標題列：拖曳移動；鍵盤可用方向鍵移動（Shift 一次移多一點），不一定要拖 -->
            <header tabindex="0" aria-label="移動視窗：拖曳，或用方向鍵"
                class="flex shrink-0 cursor-grab touch-none items-center gap-2 border-b border-hairline bg-fill py-1 pr-1 pl-2 select-none active:cursor-grabbing focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                @pointerdown="startDrag" @pointermove="onDrag" @pointerup="endDrag" @pointercancel="endDrag" @keydown="onKey">
                <span class="text-ink-faint"><RoomIcon name="grip" /></span>
                <h2 id="sm-notes-title" class="m-0 flex-1 text-base font-medium text-ink">我的推理</h2>
                <span class="text-sm text-ink-faint">只有你看得到</span>
                <button type="button" aria-label="關閉"
                    class="grid size-9 pointer-coarse:size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-ink-muted hover:bg-hairline hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
                    @pointerdown.stop @click="open = false"><RoomIcon name="close" /></button>
            </header>
            <SmNotebook v-model:text="text" v-model:tab="tab" :view="view" :my-id="myId" />
        </section>
    </Teleport>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogClose } from 'reka-ui'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import SmNotebook from './SmNotebook.vue'
import SmTimer from '../common/SmTimer.vue'

const props = defineProps({
    storageKey: { type: String, required: true }, // 每一局一份，例如 sm-notes:<房號>:<局數>
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
    sheet: { type: Boolean, default: false }, // 手機：改成底部滑出的面板
})
const open = defineModel({ type: Boolean })

const POS_KEY = 'sm-notes-pos-2'
const MARGIN = 8
const panel = ref(null)
const tab = ref('board')

// ── 內容 ──────────────────────────────────────────────────────────
const read = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback } catch { return fallback } }
const text = ref(read(props.storageKey, ''))
watch(() => props.storageKey, (k) => { text.value = read(k, '') })
let saveTimer = null
watch(text, (t) => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => { try { localStorage.setItem(props.storageKey, t) } catch { /* 略過 */ } }, 300)
})

// ── 位置與大小（記住上次的位置，所有局共用）────────────────────────
function loadLayout() {
    const w = Math.min(420, window.innerWidth - MARGIN * 2)
    const h = Math.min(560, window.innerHeight - 200)
    const base = { x: window.innerWidth - w - 24, y: window.innerHeight - h - 110, w, h }
    try { return { ...base, ...JSON.parse(read(POS_KEY, '{}')) } } catch { return base }
}
const layout = loadLayout()
const pos = ref({ x: layout.x, y: layout.y })
const size = ref({ w: layout.w, h: layout.h })

// 視窗縮小或拉大小之後，確保整個面板還在畫面裡
function clamp() {
    const el = panel.value
    const w = el?.offsetWidth ?? size.value.w
    const h = el?.offsetHeight ?? size.value.h
    pos.value = {
        x: Math.min(Math.max(MARGIN, pos.value.x), Math.max(MARGIN, window.innerWidth - w - MARGIN)),
        y: Math.min(Math.max(MARGIN, pos.value.y), Math.max(MARGIN, window.innerHeight - h - MARGIN)),
    }
}
function saveLayout() {
    try { localStorage.setItem(POS_KEY, JSON.stringify({ ...pos.value, ...size.value })) } catch { /* 略過 */ }
}

// ── 拖曳標題列 ────────────────────────────────────────────────────
let drag = null
function startDrag(e) {
    if (e.button !== undefined && e.button !== 0) return
    drag = { dx: e.clientX - pos.value.x, dy: e.clientY - pos.value.y }
    e.currentTarget.setPointerCapture?.(e.pointerId)
}
function onDrag(e) {
    if (!drag) return
    pos.value = { x: e.clientX - drag.dx, y: e.clientY - drag.dy }
    clamp()
}
function endDrag() {
    if (!drag) return
    drag = null
    saveLayout()
}

// 鍵盤移動（拖曳的替代方式）
const KEY_STEP = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
function onKey(e) {
    const d = KEY_STEP[e.key]
    if (!d) return
    e.preventDefault()
    const step = e.shiftKey ? 96 : 24
    pos.value = { x: pos.value.x + d[0] * step, y: pos.value.y + d[1] * step }
    clamp()
    saveLayout()
}

// 右下角拉大小（CSS resize）：記下新的尺寸
let ro = null
watch(panel, (el) => {
    ro?.disconnect()
    if (!el || typeof ResizeObserver === 'undefined') return
    ro = new ResizeObserver(() => {
        const w = el.offsetWidth, h = el.offsetHeight
        if (w === size.value.w && h === size.value.h) return
        size.value = { w, h }
        clamp()
        saveLayout()
    })
    ro.observe(el)
    clamp()
})

onMounted(() => window.addEventListener('resize', clamp))
onUnmounted(() => {
    window.removeEventListener('resize', clamp)
    ro?.disconnect()
    clearTimeout(saveTimer)
    try { localStorage.setItem(props.storageKey, text.value) } catch { /* 略過 */ }
})
</script>
