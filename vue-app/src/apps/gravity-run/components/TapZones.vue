<template>
    <!--
      同機多人觸控區：整塊區域（不是按鈕），點該區任意位置 = 該玩家翻轉。
      2 人左右半、3 人三欄、4 人 2×2 象限或四欄。區與區交界 8px 死區（只畫淡分隔線）；
      四周依安全區（瀏海、手勢列）內縮。插槽 #zone 用於選角色階段在各區放選單。
    -->
    <div ref="root" class="absolute inset-0 touch-none overscroll-none select-none
        pt-[max(env(safe-area-inset-top),6px)] pr-[max(env(safe-area-inset-right),10px)] pb-[max(env(safe-area-inset-bottom),6px)] pl-[max(env(safe-area-inset-left),10px)]">
        <div class="relative size-full">
            <div v-for="(z, i) in zones" :key="i" class="absolute overflow-hidden"
                :style="{ left: pct(z.x), top: pct(z.y), width: pct(z.w), height: pct(z.h) }">
                <!-- 淡色底 + 點擊閃光 -->
                <div class="absolute inset-[4px] rounded-tile transition-opacity duration-150 ease-soft motion-reduce:transition-none"
                    :style="{ backgroundColor: players[i]?.color, opacity: flash[i] ? Math.min(0.5, opacity + 0.25) : opacity }" />
                <!-- 邊緣色條：貼在離賽道中央最遠的外緣 -->
                <div class="absolute rounded-full" :class="barClass(z)" :style="{ backgroundColor: players[i]?.color }" />
                <!-- 頭像與名稱 -->
                <div v-if="showAvatars && players[i] && !$slots.zone"
                    class="absolute flex items-center gap-1.5 text-sm font-semibold" :class="labelClass(z)" :style="{ color: players[i].color }">
                    <CharIcon :shape="players[i].shape" :color="players[i].color" class="size-5" />
                    <span>{{ players[i].label }}</span>
                    <span v-if="paused[i]" class="text-xs font-normal text-ink-muted">（暫停輸入）</span>
                </div>
                <div v-if="$slots.zone" class="absolute inset-[4px] overflow-y-auto">
                    <slot name="zone" :index="i" :zone="z" />
                </div>
            </div>
            <!-- 交界分隔線（純裝飾；賽道上方中間不放控制元件） -->
            <div v-for="(l, k) in dividers" :key="'d' + k" class="pointer-events-none absolute bg-ink/15"
                :style="l" />
        </div>
    </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import CharIcon from './CharIcon.vue'
import { zoneLayout, createZoneInput } from '../engine/input.js'
import { LOCAL } from '../data/constants.js'

const props = defineProps({
    players: { type: Array, required: true }, // [{ label, shape, color(hex) }]
    layout4: { type: String, default: 'quad' },
    opacity: { type: Number, default: 0.14 },
    showAvatars: { type: Boolean, default: true },
    vibrate: { type: Boolean, default: true },
    active: { type: Boolean, default: false }, // false＝不送翻轉（選角色、倒數、暫停時）
})
const emit = defineEmits(['flip'])

const root = ref(null)
const zones = computed(() => zoneLayout(props.players.length, props.layout4))
const flash = ref([])
const paused = ref([])
const pct = v => `${v * 100}%`

const dividers = computed(() => {
    const out = []
    const xs = new Set()
    const ys = new Set()
    for (const z of zones.value) {
        if (z.x > 0) xs.add(z.x)
        if (z.y > 0) ys.add(z.y)
    }
    xs.forEach(x => out.push({ left: `calc(${pct(x)} - 0.5px)`, top: '8px', bottom: '8px', width: '1px' }))
    ys.forEach(y => out.push({ top: `calc(${pct(y)} - 0.5px)`, left: '8px', right: '8px', height: '1px' }))
    return out
})

function barClass(z) {
    if (z.h < 1) return z.y === 0 ? 'top-1 left-6 right-6 h-1' : 'bottom-1 left-6 right-6 h-1'
    return 'bottom-1 left-6 right-6 h-1'
}
function labelClass(z) {
    const middle = z.x > 0 && z.x + z.w < 0.999
    // 中間欄的名牌放上面，避開底部正中的暫停鍵
    const v = (z.h < 1 && z.y === 0) || middle ? 'top-3' : 'bottom-3'
    const h = z.x === 0 ? 'left-4' : middle ? 'left-1/2 -translate-x-1/2' : 'right-4'
    return `${v} ${h}`
}

const timers = []
function onFlip(i, ts) {
    if (!props.active) return
    emit('flip', i, ts)
    flash.value[i] = true
    clearTimeout(timers[i])
    timers[i] = setTimeout(() => { flash.value[i] = false }, 110)
    if (props.vibrate) try { navigator.vibrate?.(12) } catch { /* 不支援就算了 */ }
}

let off = null
onMounted(() => {
    off = createZoneInput(root.value, {
        getZones: () => zones.value,
        onFlip,
        deadzone: LOCAL.zoneDeadzonePx,
        cancelPauseMs: LOCAL.pointerCancelPauseMs,
    })
    // pointercancel 時提示該區暫停一下（輸入層已擋掉，這裡只負責顯示）
    root.value.addEventListener('pointercancel', markPaused)
})
function markPaused(e) {
    const r = root.value.getBoundingClientRect()
    const i = zones.value.findIndex(z => {
        const x = (e.clientX - r.left) / r.width
        const y = (e.clientY - r.top) / r.height
        return x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h
    })
    if (i < 0) return
    paused.value[i] = true
    setTimeout(() => { paused.value[i] = false }, LOCAL.pointerCancelPauseMs)
}
onUnmounted(() => {
    off?.()
    root.value?.removeEventListener('pointercancel', markPaused)
    timers.forEach(clearTimeout)
})
</script>
