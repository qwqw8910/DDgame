<template>
    <section class="flex flex-col gap-3 rounded-tile bg-raised p-5 shadow-(--shadow-tile)" aria-label="我的角色">
        <h3 class="m-0 flex items-baseline justify-between gap-2 font-display text-xl font-normal text-ink">
            我的角色
            <span class="text-base text-ink-muted">{{ summary }}</span>
        </h3>

        <div class="flex flex-col gap-3 sm:flex-row sm:items-stretch">
            <!-- 3D 預覽（只在 3D 模式載入 three；2D 或不支援時只顯示顏色） -->
            <div class="relative h-40 shrink-0 overflow-hidden rounded-tile bg-fill sm:h-auto sm:w-40" aria-hidden="true">
                <canvas ref="canvasEl" class="block size-full" :class="previewReady ? '' : 'opacity-0'"></canvas>
                <div v-if="!previewReady" class="absolute inset-0 grid place-items-center">
                    <span class="size-16 rounded-full ring-2 ring-hairline" :style="{ background: hexOf(look.color) }"></span>
                </div>
            </div>

            <div class="flex min-w-0 flex-1 flex-col gap-3">
                <div role="radiogroup" aria-label="動物" class="grid grid-cols-3 gap-2" @keydown="onRadioKey($event, 'animal')">
                    <button v-for="a in ANIMALS" :key="a.id" type="button" role="radio" :aria-checked="look.animal === a.id"
                        :data-id="a.id" :tabindex="look.animal === a.id ? 0 : -1" :disabled="!canEdit"
                        class="h-11 cursor-pointer rounded-inset border-0 bg-fill px-2 text-base text-ink transition-[background-color,box-shadow,scale] duration-150 ease-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                        :class="look.animal === a.id ? 'shadow-[0_0_0_2px_var(--color-brand)] font-medium' : 'hover:bg-hairline'"
                        @click="pick({ animal: a.id })">{{ a.name }}</button>
                </div>
                <div role="radiogroup" aria-label="顏色" class="flex flex-wrap gap-1" @keydown="onRadioKey($event, 'color')">
                    <button v-for="c in COLORS" :key="c.id" type="button" role="radio" :aria-checked="look.color === c.id"
                        :data-id="c.id" :tabindex="look.color === c.id ? 0 : -1"
                        :aria-label="`${c.name}${isTaken(c.id) ? '（已被選走）' : ''}`" :title="isTaken(c.id) ? `${c.name}：這個動物的這個顏色已被別人選走` : c.name"
                        :disabled="!canEdit || isTaken(c.id)"
                        class="grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 transition-[scale] duration-150 ease-soft active:scale-[0.92] disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand motion-reduce:transition-none"
                        @click="pick({ color: c.id })">
                        <span class="relative grid size-8 place-items-center rounded-full ring-2 transition-[box-shadow] duration-150"
                            :class="[look.color === c.id ? 'ring-brand ring-offset-2 ring-offset-raised' : 'ring-black/25', isTaken(c.id) ? 'opacity-30' : '']"
                            :style="{ background: c.hex }">
                            <svg v-if="look.color === c.id" viewBox="0 0 20 20" class="size-4 text-black/70" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>
                        </span>
                    </button>
                </div>
                <p v-if="!canEdit" class="m-0 text-base text-ink-faint">觀戰中，不能更換角色。</p>
            </div>
        </div>

        <!-- 大家的角色：確認別人看到的和我選的一致 -->
        <ul v-if="others.length" class="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-base text-ink-muted" aria-label="大家選的角色">
            <li v-for="o in others" :key="o.id" class="flex items-center gap-1.5">
                <span class="size-3 rounded-full ring-1 ring-black/30" :style="{ background: hexOf(o.look.color) }" aria-hidden="true"></span>
                {{ o.name }}・{{ animalName(o.look.animal) }}
            </li>
        </ul>
    </section>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { ANIMALS, COLORS, COLOR_HEX, animalName, colorName, autoLook } from '../data/looks.js'

const props = defineProps({
    look: { type: Object, default: null },        // 目前的選擇（伺服器為準）
    looks: { type: Object, default: () => ({}) }, // 房間裡所有人的 { id → look }
    names: { type: Object, default: () => ({}) }, // id → 暱稱
    myId: { type: String, default: null },
    canEdit: { type: Boolean, default: true },
    preview3d: { type: Boolean, default: true },
})
const emit = defineEmits(['choose'])

const canvasEl = ref(null)
const previewReady = ref(false)
const look = computed(() => props.look ?? autoLook(1))
const hexOf = c => COLOR_HEX[c] ?? '#888'
const summary = computed(() => `${animalName(look.value.animal)}・${colorName(look.value.color)}`)

const takenColors = computed(() => new Set(Object.entries(props.looks)
    .filter(([id, l]) => id !== props.myId && l.animal === look.value.animal).map(([, l]) => l.color)))
const isTaken = c => takenColors.value.has(c)

const others = computed(() => Object.entries(props.looks)
    .filter(([id]) => id !== props.myId && props.names[id])
    .map(([id, l]) => ({ id, look: l, name: props.names[id] })))

// 單選群組的方向鍵（roving tabindex）：左右／上下切換並選取，顏色會跳過已被選走的
function onRadioKey(e, key) {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!dir || !props.canEdit) return
    e.preventDefault()
    const list = (key === 'animal' ? ANIMALS : COLORS).map(x => x.id).filter(id => key === 'animal' || id === look.value.color || !isTaken(id))
    const i = list.indexOf(look.value[key])
    const next = list[(i + dir + list.length) % list.length]
    pick({ [key]: next })
    const group = e.currentTarget
    nextTick(() => group.querySelector(`[data-id="${next}"]`)?.focus())
}

function pick(patch) {
    if (!props.canEdit) return
    emit('choose', { animal: look.value.animal, color: look.value.color, ...patch })
}

// ── 預覽 ──────────────────────────────────────────────────────────
let preview = null, ro = null, disposed = false
onMounted(async () => {
    if (!props.preview3d || !canvasEl.value) return
    try {
        const mod = await import('../three/preview.js')
        if (disposed) return
        preview = mod.createPreview(canvasEl.value, { reducedMotion: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches })
        const r = canvasEl.value.getBoundingClientRect()
        preview.resize(r.width || 160, r.height || 160)
        preview.setLook(withHex(look.value))
        ro = new ResizeObserver(([e]) => { const { width, height } = e.contentRect; if (width && height) preview?.resize(width, height) })
        ro.observe(canvasEl.value)
        previewReady.value = true
    } catch (err) {
        console.warn('[werewolf 3D] 角色預覽無法使用：', err)
    }
})
const withHex = l => ({ ...l, hex: COLOR_HEX[l.color] })
watch(look, l => preview?.setLook(withHex(l)), { deep: true })
onBeforeUnmount(() => { disposed = true; ro?.disconnect(); preview?.dispose(); preview = null })
</script>
