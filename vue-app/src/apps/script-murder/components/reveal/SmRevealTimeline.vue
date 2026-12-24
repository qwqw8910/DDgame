<template>
    <!-- 真相時間線重演：一格一格播，平面圖上亮出這一格發生的地點（時間線項目的 loc） -->
    <!-- 電腦版：左邊平面圖＋目前這一格（固定不動），右邊完整時間線 -->
    <div class="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
        <section :class="[tile, 'lg:sticky lg:top-16']">
            <div class="mb-3 flex items-center justify-between gap-2">
                <h3 :class="labelTitle">案發經過重演</h3>
                <p class="m-0 text-sm tabular-nums text-ink-muted">{{ idx + 1 }} / {{ timeline.length }}</p>
            </div>

            <!-- 平面圖：這一格的地點亮起來；不在圖上的地點沿用上一張圖、壓暗 -->
            <div v-if="shownMap" class="relative overflow-hidden rounded-inset bg-black">
                <img :src="assetUrl(script.id, shownMap.image)" :alt="`${shownMap.name}平面圖`"
                    :class="['block w-full transition-opacity duration-500', currentLoc ? 'opacity-90' : 'opacity-35']" />
                <span class="absolute top-2 left-2 rounded-full bg-black/70 px-2.5 py-0.5 text-sm text-white">{{ shownMap.name }}</span>
                <template v-for="l in mapLocations" :key="l.id">
                    <span v-if="l.id === currentLoc?.id" class="sm-tl-pin" :style="{ left: `${l.x}%`, top: `${l.y}%` }">
                        <span class="sm-tl-pin-label">{{ l.name }}</span>
                    </span>
                    <span v-else class="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/40" :style="{ left: `${l.x}%`, top: `${l.y}%` }" aria-hidden="true" />
                </template>
                <p v-if="!currentLoc" class="absolute inset-x-0 bottom-2 m-0 text-center text-sm text-white/80">{{ offMapText }}</p>
            </div>

            <!-- 目前這一格 -->
            <Transition name="sm-tl" mode="out-in">
                <div :key="idx" class="mt-4" aria-live="polite">
                    <p class="m-0 font-text text-3xl font-medium tabular-nums text-brand-ink">{{ entry?.t }}</p>
                    <p :class="[storyText, 'm-0 mt-2 text-xl max-sm:text-lg']"><SmText :text="entry?.text" /></p>
                </div>
            </Transition>

            <div class="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" :class="ghostBtn" :disabled="idx === 0" @click="go(idx - 1)">上一格</button>
                <button type="button" :class="primaryBtn" :disabled="idx >= timeline.length - 1" @click="go(idx + 1)">下一格</button>
                <span class="flex-1" />
                <button type="button" :class="[smallBtn, playing ? 'bg-ink text-canvas' : 'bg-fill text-ink hover:bg-hairline']" :aria-pressed="playing" @click="toggle">
                    {{ playing ? '暫停' : '自動播放' }}
                </button>
            </div>
        </section>

        <!-- 全部時間線：點一格跳過去（電腦版固定高度、自己捲動） -->
        <section :class="[tile, 'lg:sticky lg:top-16 lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto']">
            <h3 :class="sectionTitle">完整時間線</h3>
            <ol class="m-0 flex list-none flex-col p-0">
                <li v-for="(t, i) in timeline" :key="i" :ref="el => { if (el) items[i] = el }">
                    <button type="button" :aria-current="i === idx ? 'step' : undefined"
                        :class="['grid w-full cursor-pointer grid-cols-[5.5rem_1fr] gap-2 border-0 border-l-2 bg-transparent py-1.5 pl-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-brand',
                            i === idx ? 'border-brand bg-brand-soft' : i < idx ? 'border-hairline opacity-70' : 'border-hairline opacity-45 hover:opacity-80']"
                        @click="go(i)">
                        <span class="font-medium tabular-nums text-brand-ink">{{ t.t }}</span>
                        <span :class="[storyText, 'text-base']"><SmText :text="t.text" /></span>
                    </button>
                </li>
            </ol>
        </section>
    </div>
</template>

<script setup>
import { ref, computed, watch, onUnmounted } from 'vue'
import SmText from '../common/SmText.vue'
import { assetUrl } from '../../data/constants.js'
import { tile, labelTitle, sectionTitle, storyText, primaryBtn, ghostBtn, smallBtn } from '../../data/ui.js'

const props = defineProps({
    timeline: { type: Array, required: true },
    script: { type: Object, required: true },
})

const STEP_MS = 4500
const idx = ref(0)
const entry = computed(() => props.timeline[idx.value] ?? null)
const locOf = id => (props.script.locations ?? []).find(l => l.id === id) ?? null
const currentLoc = computed(() => {
    const l = locOf(entry.value?.loc)
    return l?.map ? l : null
})
// 這一格不在圖上時，沿用最近一格有圖的樓層
const shownMapId = computed(() => {
    for (let i = idx.value; i >= 0; i--) {
        const l = locOf(props.timeline[i]?.loc)
        if (l?.map) return l.map
    }
    return props.script.maps?.[0]?.id ?? ''
})
const shownMap = computed(() => (props.script.maps ?? []).find(m => m.id === shownMapId.value) ?? null)
const mapLocations = computed(() => (props.script.locations ?? []).filter(l => l.map === shownMapId.value))
const offMapText = computed(() => (entry.value?.loc ? `${locOf(entry.value.loc)?.name ?? ''}（不在平面圖上）` : '這一格不在平面圖上'))

const playing = ref(false)
let timer = null
function stop() { playing.value = false; clearInterval(timer) }
function go(i) {
    idx.value = Math.max(0, Math.min(props.timeline.length - 1, i))
    if (idx.value >= props.timeline.length - 1) stop()
}
function toggle() {
    if (playing.value) return stop()
    if (idx.value >= props.timeline.length - 1) idx.value = 0
    playing.value = true
    timer = setInterval(() => go(idx.value + 1), STEP_MS)
}
onUnmounted(() => clearInterval(timer))

// 電腦版兩欄時，右邊清單跟著捲到目前這一格（手機是上下排，捲動會把平面圖推出畫面，所以不捲）
const items = []
const wideQuery = typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)') : null
watch(idx, (i) => {
    if (wideQuery?.matches) items[i]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
})
</script>

<style scoped>
/* 這一格的地點：血紅圖釘＋往外擴的波紋＋名稱 */
.sm-tl-pin {
    position: absolute;
    width: 1.1rem;
    height: 1.1rem;
    border-radius: 999px;
    background: var(--color-brand);
    box-shadow: 0 0 0 3px #fff;
    transform: translate(-50%, -50%);
    animation: sm-tl-ping 1.6s ease-out infinite;
}
.sm-tl-pin-label {
    position: absolute;
    bottom: calc(100% + 0.5rem);
    left: 50%;
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    background: rgb(0 0 0 / 0.8);
    color: #fff;
    font-size: 0.8rem;
    white-space: nowrap;
    transform: translateX(-50%);
}
@keyframes sm-tl-ping {
    0% { box-shadow: 0 0 0 3px #fff, 0 0 0 3px rgb(217 88 78 / 0.7); }
    100% { box-shadow: 0 0 0 3px #fff, 0 0 0 22px rgb(217 88 78 / 0); }
}
.sm-tl-enter-active, .sm-tl-leave-active { transition: opacity 250ms ease, transform 250ms ease; }
.sm-tl-enter-from { opacity: 0; transform: translateY(8px); }
.sm-tl-leave-to { opacity: 0; transform: translateY(-6px); }
@media (prefers-reduced-motion: reduce) {
    .sm-tl-pin { animation: none; }
    .sm-tl-enter-active, .sm-tl-leave-active { transition: none; }
}
</style>
