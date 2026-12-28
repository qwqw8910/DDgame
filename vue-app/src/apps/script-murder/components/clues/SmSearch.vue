<template>
    <div class="flex flex-col gap-3">
        <section :class="tile">
            <div class="mb-2 flex min-h-7 flex-wrap items-center justify-between gap-2">
                <h3 :class="labelTitle">現場</h3>
                <p v-if="v.me && !searching" class="m-0 text-base text-ink-muted">現在不是搜證時間</p>
                <span v-else-if="v.me" class="flex items-center gap-2 text-base text-ink-muted">
                    搜證點 <SmPoints :points="v.me.points" :max="v.me.pointsMax" />
                </span>
            </div>
            <p v-if="exhausted" class="m-0 mb-2 rounded-inset bg-fill px-3 py-2 text-base text-ink" role="status">
                這一幕能查的都查完了。
            </p>

            <!-- 樓層切換：標出每層還有多少卡 -->
            <div v-if="maps.length > 1" class="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="樓層">
                <button v-for="m in maps" :key="m.id" type="button" :aria-pressed="m.id === mapId"
                    :class="[smallBtn, m.id === mapId ? 'bg-ink text-canvas' : 'bg-fill text-ink hover:bg-hairline']" @click="mapId = m.id">
                    {{ m.name }}<span v-if="badge(floorTally[m.id])" aria-hidden="true">・{{ badge(floorTally[m.id]) }}</span>
                    <span class="sr-only">{{ spoken(floorTally[m.id]) }}</span>
                </button>
            </div>

            <!-- 地圖＋編號圖釘（手機上文字標籤會互相擋住，所以圖上只放編號，名稱列在下方） -->
            <div v-if="currentMap" class="relative overflow-hidden rounded-inset">
                <img :src="assetUrl(v.script.id, currentMap.image)" :alt="`${currentMap.name}平面圖`" class="block w-full" />
                <button v-for="(l, i) in mapLocations" :key="l.id" type="button" :aria-label="`${nameOf(l)}${isOpen(l) ? spoken(tally[l.id]) : `，${opensAt(l)}開放`}`" :aria-pressed="l.id === locId"
                    :class="['absolute grid size-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-2 text-sm font-bold shadow-md transition-transform duration-150 after:absolute after:-inset-2 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                        !isOpen(l) ? 'border-transparent bg-ink/60 text-canvas/70' : l.id === locId ? 'border-raised bg-brand text-on-brand scale-110' : 'border-brand bg-raised text-ink']"
                    :style="{ left: `${l.x}%`, top: `${l.y}%` }" @click="pick(l.id)">
                    {{ i + 1 }}
                    <span v-if="searching && isOpen(l)" aria-hidden="true"
                        :class="['absolute -top-2.5 -right-2.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-semibold tabular-nums ring-2 ring-raised',
                            badge(tally[l.id]) ? 'bg-ink text-canvas' : 'bg-fill text-ink-muted']">
                        <template v-if="badge(tally[l.id])">{{ badge(tally[l.id]) }}</template>
                        <svg v-else viewBox="0 0 24 24" class="size-3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                    </span>
                </button>
            </div>
            <p v-if="searching" class="m-0 mt-1.5 text-sm text-ink-faint">數字＝還沒翻的卡，＋＝你可以深入調查</p>

            <!-- 地點清單：這一層的（帶編號）＋沒有地圖的。還沒開放的上鎖，只寫第幾幕開放（名稱後端不送，主持人才有） -->
            <div class="mt-2 flex flex-wrap gap-1.5">
                <button v-for="(l, i) in listed" :key="l.id" type="button" :aria-pressed="l.id === locId"
                    :class="[smallBtn, l.id === locId ? 'bg-brand text-on-brand' : isOpen(l) ? 'bg-fill text-ink hover:bg-hairline' : 'bg-transparent text-ink-muted ring-1 ring-hairline ring-inset hover:bg-fill']"
                    @click="pick(l.id)">
                    <RoomIcon v-if="!isOpen(l)" name="lock" class="!size-4" />
                    {{ l.map ? `${i + 1}. ` : '' }}{{ l.name }}<span v-if="badge(tally[l.id])" aria-hidden="true">・{{ badge(tally[l.id]) }}</span>
                    <span class="sr-only">{{ l.name ? spoken(tally[l.id]) : `${nameOf(l)}，` }}</span>
                    <span v-if="!isOpen(l)" class="text-sm font-normal">{{ opensAt(l) }}開放</span>
                </button>
            </div>
        </section>

        <!-- 電腦版：卡片直接列在地圖下方 -->
        <section v-if="!sheet && currentLoc" ref="cardsRef" :class="[tile, 'overflow-hidden']" aria-live="polite">
            <SmLocationScene compact :script-id="v.script.id" :location="currentLoc" :open="isOpen(currentLoc)" />
            <h3 :class="[sectionTitle, 'relative']">{{ nameOf(currentLoc) }}</h3>
            <SmSearchCards :view="v" :location="currentLoc" :my-id="myId" @search="id => emit('search', id)" @deep="id => emit('deep', id)" />
        </section>

        <!-- 手機：點圖釘從下方滑出（焦點陷阱、Esc、點背景關閉由 reka-ui 處理） -->
        <DialogRoot v-if="sheet" v-model:open="sheetOpen">
            <DialogPortal>
                <DialogOverlay class="sm-sheet-overlay fixed inset-0 z-40 bg-black/60" />
                <DialogContent v-if="currentLoc" :aria-describedby="undefined"
                    class="sm-sheet fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[80dvh] max-w-3xl flex-col rounded-t-tile bg-raised font-text text-ink shadow-[0_-8px_30px_rgb(0_0_0/0.45)] outline-none">
                    <header class="flex shrink-0 items-center gap-3 border-b border-hairline py-2 pr-2 pl-4">
                        <DialogTitle class="m-0 min-w-0 flex-1 font-text text-lg font-semibold text-ink">{{ nameOf(currentLoc) }}</DialogTitle>
                        <SmPoints v-if="v.me && searching" :points="v.me.points" :max="v.me.pointsMax" />
                        <SmTimer :ends-at="view.endsAt" />
                        <DialogClose aria-label="關閉"
                            class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-ink-muted hover:bg-fill hover:text-ink focus-visible:outline-2 focus-visible:outline-brand">
                            <RoomIcon name="close" />
                        </DialogClose>
                    </header>
                    <div class="min-h-0 overflow-y-auto overscroll-contain p-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
                        <SmLocationScene :script-id="v.script.id" :location="currentLoc" :open="isOpen(currentLoc)" />
                        <SmSearchCards :view="v" :location="currentLoc" :my-id="myId" @search="id => emit('search', id)" @deep="id => emit('deep', id)" />
                    </div>
                </DialogContent>
            </DialogPortal>
        </DialogRoot>
    </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogClose } from 'reka-ui'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import SmPoints from './SmPoints.vue'
import SmTimer from '../common/SmTimer.vue'
import SmSearchCards from './SmSearchCards.vue'
import SmLocationScene from './SmLocationScene.vue'
import { assetUrl } from '../../data/constants.js'
import { isSearching, tallyOf, hasSearchLeft } from '../../data/search.js'
import { tile, sectionTitle, labelTitle, smallBtn } from '../../data/ui.js'
import { actShortTitle } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
    sheet: { type: Boolean, default: false }, // 手機：卡片放在底部滑出的面板
})
const emit = defineEmits(['search', 'deep'])

const v = computed(() => props.view)
const maps = computed(() => v.value.script.maps ?? [])
const locations = computed(() => v.value.script.locations ?? [])
const searching = computed(() => isSearching(v.value))
const exhausted = computed(() => searching.value && !!v.value.me && !hasSearchLeft(v.value, props.myId))
const isOpen = l => (l.fromAct ?? 0) <= v.value.actIndex
const opensAt = l => actShortTitle(v.value, l.fromAct)
const nameOf = l => l.name ?? '還沒開放的地點'

// ── 每個地點、每層樓還有多少事可以做 ──
const tally = computed(() => Object.fromEntries(locations.value.map(l => [l.id, tallyOf(v.value, props.myId, c => c.location === l.id)])))
const floorTally = computed(() => Object.fromEntries(maps.value.map((m) => {
    const ts = locations.value.filter(l => l.map === m.id).map(l => tally.value[l.id])
    return [m.id, { open: ts.reduce((n, t) => n + t.open, 0), deep: ts.reduce((n, t) => n + t.deep, 0) }]
})))
const badge = t => `${t.open || ''}${t.deep ? '＋' : ''}`
const spoken = t => [t.open && `，還有 ${t.open} 張卡`, t.deep && '，可以深入調查'].filter(Boolean).join('')

const mapId = ref(maps.value[0]?.id ?? '')
const locId = ref('')
const sheetOpen = ref(false)
const currentMap = computed(() => maps.value.find(m => m.id === mapId.value) ?? null)
const mapLocations = computed(() => locations.value.filter(l => l.map === mapId.value))
const listed = computed(() => [...mapLocations.value, ...locations.value.filter(l => !l.map)])
const currentLoc = computed(() => locations.value.find(l => l.id === locId.value) ?? null)

// 電腦版：卡片在地圖下面，點了地點就捲到剛好看得到（已經看得到就不動）
const cardsRef = ref(null)
function pick(id) {
    locId.value = id
    if (props.sheet) { sheetOpen.value = true; return }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    nextTick(() => cardsRef.value?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }))
}

// 換樓層時，如果選的地點不在這層就清掉
watch(mapId, () => { if (currentLoc.value?.map && currentLoc.value.map !== mapId.value) locId.value = '' })

// 開始搜證時先選好第一個有東西可查的地點，並切到那一層（手機只標出來，不自動彈出面板擋住地圖）
watch(() => (searching.value ? `${v.value.gameNo}|${v.value.actIndex}` : ''), (key) => {
    if (!key) return
    const opened = locations.value.filter(isOpen)
    const first = opened.find(l => tally.value[l.id].open) ?? opened.find(l => tally.value[l.id].deep) ?? opened[0]
    if (!first) return
    if (first.map) mapId.value = first.map
    locId.value = first.id
}, { immediate: true })
</script>
