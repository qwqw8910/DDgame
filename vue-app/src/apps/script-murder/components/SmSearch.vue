<template>
    <div class="flex flex-col gap-3">
        <section :class="tile">
            <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 class="m-0 font-display text-xl font-normal text-ink">現場</h3>
                <p v-if="v.me" class="m-0 text-base" :class="canSearch ? 'text-brand' : 'text-ink-muted'">
                    {{ canSearch ? `搜證點剩 ${v.me.points} 點` : '現在不是搜證時間' }}
                </p>
            </div>

            <!-- 樓層切換 -->
            <div v-if="maps.length > 1" class="mb-2 flex flex-wrap gap-1.5" role="tablist" aria-label="樓層">
                <button v-for="m in maps" :key="m.id" type="button" role="tab" :aria-selected="m.id === mapId"
                    :class="[smallBtn, m.id === mapId ? 'bg-ink text-canvas' : 'bg-fill text-ink hover:bg-hairline']" @click="mapId = m.id">
                    {{ m.name }}
                </button>
            </div>

            <!-- 地圖＋編號圖釘（手機上文字標籤會互相擋住，所以圖上只放編號，名稱列在下方） -->
            <div v-if="currentMap" class="relative overflow-hidden rounded-inset">
                <img :src="assetUrl(v.script.id, currentMap.image)" :alt="`${currentMap.name}平面圖`" class="block w-full" />
                <button v-for="(l, i) in mapLocations" :key="l.id" type="button" :aria-label="l.name" :aria-pressed="l.id === locId"
                    :class="['absolute grid size-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-2 text-sm font-bold shadow-md transition-transform duration-150 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                        !isOpen(l) ? 'border-transparent bg-ink/60 text-canvas/70' : l.id === locId ? 'border-raised bg-brand text-on-brand scale-110' : 'border-brand bg-raised text-ink']"
                    :style="{ left: `${l.x}%`, top: `${l.y}%` }" @click="locId = l.id">
                    {{ i + 1 }}
                </button>
            </div>

            <!-- 地點清單：這一層的（帶編號）＋沒有地圖的 -->
            <div class="mt-2 flex flex-wrap gap-1.5">
                <button v-for="(l, i) in mapLocations" :key="l.id" type="button" :aria-pressed="l.id === locId"
                    :class="[smallBtn, l.id === locId ? 'bg-brand text-on-brand' : 'bg-fill text-ink hover:bg-hairline']" :disabled="!isOpen(l)"
                    @click="locId = l.id">
                    {{ i + 1 }}. {{ l.name }}<template v-if="isOpen(l) && openCount(l.id)">・{{ openCount(l.id) }}</template>
                </button>
                <button v-for="l in offMapLocations" :key="l.id" type="button" :aria-pressed="l.id === locId"
                    :class="[smallBtn, l.id === locId ? 'bg-brand text-on-brand' : 'bg-fill text-ink hover:bg-hairline']" :disabled="!isOpen(l)"
                    @click="locId = l.id">
                    {{ l.name }}<template v-if="isOpen(l) && openCount(l.id)">・{{ openCount(l.id) }}</template>
                </button>
            </div>
        </section>

        <section v-if="currentLoc" :class="tile" aria-live="polite">
            <h3 :class="sectionTitle">{{ currentLoc.name }}</h3>
            <p v-if="!isOpen(currentLoc)" class="m-0 text-base text-ink-muted">這裡第 {{ currentLoc.fromAct }} 幕才開放搜證。</p>
            <p v-else-if="!cardsHere.length" class="m-0 text-base text-ink-muted">{{ v.phase === 'act' && v.step !== 'search' ? '搜證開始後才能調查這裡。' : '這裡目前沒有可以調查的東西。' }}</p>
            <div v-else class="flex flex-col gap-2">
                <SmClueCard v-for="c in cardsHere" :key="c.id" :clue="c" :script-id="v.script.id" :my-id="myId" :names="v.names"
                    :can-search="canSearch" :points="v.me?.points ?? 0"
                    @search="id => emit('search', id)" @deep="id => emit('deep', id)" />
            </div>
        </section>
    </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import SmClueCard from './SmClueCard.vue'
import { assetUrl } from '../data/constants.js'
import { tile, sectionTitle, smallBtn } from '../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const emit = defineEmits(['search', 'deep'])

const v = computed(() => props.view)
const maps = computed(() => v.value.script.maps ?? [])
const locations = computed(() => v.value.script.locations ?? [])
const canSearch = computed(() => !!v.value.me && v.value.phase === 'act' && v.value.step === 'search')
const isOpen = l => (l.fromAct ?? 0) <= v.value.actIndex

const mapId = ref(maps.value[0]?.id ?? '')
const locId = ref('')
const currentMap = computed(() => maps.value.find(m => m.id === mapId.value) ?? null)
const mapLocations = computed(() => locations.value.filter(l => l.map === mapId.value))
const offMapLocations = computed(() => locations.value.filter(l => !l.map))
const currentLoc = computed(() => locations.value.find(l => l.id === locId.value) ?? null)

// 換樓層時，如果選的地點不在這層就清掉
watch(mapId, () => { if (currentLoc.value?.map && currentLoc.value.map !== mapId.value) locId.value = '' })

// 這個地點的卡：可翻的、被拿走的、看得到的（深入卡也算在母卡的地點）
const cardsHere = computed(() => (v.value.clues ?? []).filter(c => c.location === locId.value))
const openCount = id => (v.value.clues ?? []).filter(c => c.location === id && c.available).length
</script>
