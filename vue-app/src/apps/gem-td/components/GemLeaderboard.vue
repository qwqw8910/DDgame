<template>
    <section class="flex flex-col gap-5" aria-labelledby="gt-lb-title">
        <div>
            <h2 id="gt-lb-title" class="m-0 font-sans text-2xl font-bold text-(--gt-ink)">排行榜</h2>
            <div class="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="選擇排行榜">
                <button class="gt-chip" :aria-pressed="board === 'single'" @click="pick('single')">一般</button>
                <button class="gt-chip" :aria-pressed="board === 'relay'" @click="pick('relay')">環形接力</button>
            </div>
            <p v-if="board === 'relay'" class="gt-note mt-2 mb-0">1～6 區合併排名，前 50 名。成績是整隊的（隊伍到達波數與隊伍傷害），每位真人各一筆；用過「首領波」測試的局不列入。計分方式同一般榜。</p>
            <p v-else class="gt-note mt-1 mb-0">15 波、30 波、50 波與無盡合併排名，前 50 名。分數 =（到達波數 × 100 + 最高傷害測試的傷害比率 × 100）× 難度倍率（簡單 ×1、普通 ×1.5、困難 ×2），挑戰越長、越難，分數越高。「迷宮」是開波時蟲要走的最長路徑，括號是比空地圖最短路徑長幾倍，不同地圖也能比；只供參考，不計分。</p>
        </div>

        <div class="min-h-[200px]">
            <!-- 載入中：5 列骨架（跟正式列同一個 grid），版面不會在載入完成時突然撐開 -->
            <ol v-if="loading && !rows.length" class="m-0 flex list-none flex-col gap-2 p-0" aria-label="排行榜載入中" aria-busy="true">
                <li v-for="n in 5" :key="n" class="grid grid-cols-[2.5rem_1fr_auto] items-center gap-x-3 rounded-(--gt-radius-md) border border-(--gt-line) bg-(--gt-surface) px-3 py-2.5">
                    <span class="size-9 animate-pulse rounded-full bg-(--gt-track) motion-reduce:animate-none" />
                    <span class="flex flex-col gap-1.5"><span class="h-4 w-2/3 animate-pulse rounded bg-(--gt-track) motion-reduce:animate-none" /><span class="h-3 w-1/2 animate-pulse rounded bg-(--gt-track) motion-reduce:animate-none" /></span>
                    <span class="h-4 w-16 animate-pulse rounded bg-(--gt-track) motion-reduce:animate-none" />
                </li>
            </ol>
            <div v-else-if="error && !rows.length" class="flex flex-col items-center gap-3 py-8 text-center" role="status">
                <p class="m-0 text-(--gt-muted)">{{ error }}</p>
                <button class="gt-btn gt-btn--small" @click="load">重試</button>
            </div>
            <p v-else-if="!rows.length" class="m-0 py-8 text-center text-(--gt-muted)" role="status">還沒有紀錄，成為第一個吧。</p>
            <ol v-else class="m-0 flex list-none flex-col gap-2 p-0" aria-label="排行榜">
                <li v-for="(r, i) in rows" :key="`${i}-${r.at}`"
                    class="grid grid-cols-[2.5rem_1fr_auto] items-center gap-x-3 rounded-(--gt-radius-md) border border-(--gt-line) bg-(--gt-surface) px-3 py-2.5">
                    <span class="flex size-9 items-center justify-center rounded-full text-base font-bold"
                        :class="i < 3 ? 'bg-(--gt-accent) text-white' : 'bg-transparent text-(--gt-muted)'">{{ i + 1 }}</span>
                    <span class="min-w-0">
                        <span class="block truncate text-(--gt-ink)">{{ r.name }}
                            <span class="ml-1 rounded border border-(--gt-line) px-1.5 text-(--gt-muted)">{{ modeName(r.waves) }}</span>
                        </span>
                        <span class="gt-note block truncate">{{ diffName(r.difficulty) }} · {{ r.zones ? `${r.zones} 區` : r.livesMode === 'solo' ? '獨立血量' : '共用血量' }} · {{ r.playerCount }} 人 · {{ fmtDate(r.at) }}</span>
                        <!-- 戰績細節：手機放在中間欄第三行、可以換行；sm 以上放回右欄 -->
                        <span v-if="sub(r)" class="gt-note block sm:hidden">{{ sub(r) }}</span>
                    </span>
                    <span class="text-right">
                        <span class="block font-bold text-(--gt-ink)">{{ main(r) }}</span>
                        <span v-if="sub(r)" class="gt-note block max-sm:hidden">{{ sub(r) }}</span>
                    </span>
                </li>
            </ol>
        </div>
    </section>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { SERVER_URL } from '@/shared/api/config.js'
import { formatBig, formatTime } from '../data/format.js'

const DIFFICULTIES = { easy: '簡單', normal: '普通', hard: '困難' }

const props = defineProps({
    initial: { type: String, default: 'single' }, // 'single' 或 'relay'：先顯示哪個榜
})
const board = ref(props.initial)
const rows = ref([])
const loading = ref(false)
const error = ref('')

const diffName = id => DIFFICULTIES[id] ?? id
const modeName = w => (w === 0 ? '無盡' : `${w} 波`)

const fmtDate = (iso) => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const p = n => String(n).padStart(2, '0')
    return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
const fmtTime = formatTime
const main = r => `${formatBig(r.score)} 分`
function sub(r) {
    const parts = [r.cleared ? '通關' : `第 ${r.reachedWave} 波`]
    if (r.cleared && r.clearSeconds !== null) parts.push(fmtTime(r.clearSeconds))
    if (r.damageRatio !== null) parts.push(`傷害 ${Math.round(r.damageRatio * 100)}%`)
    if (r.pathRatio !== null) parts.push(`迷宮 ${r.maxPathLen} 格（×${r.pathRatio}）`)
    return parts.join(' · ')
}

// 兩個榜的結果各自快取在元件內：切回來先顯示快取，再背景更新
const cache = new Map()
// 競態：快速切頁籤時，舊請求比較晚回來不能蓋掉新的（reqId 比對 + AbortController 取消上一個）
let reqId = 0
let controller = null

function pick(kind) {
    if (kind === board.value && !error.value) return
    board.value = kind
    load()
}

async function load() {
    const token = ++reqId
    const kind = board.value
    controller?.abort()
    controller = new AbortController()
    const cached = cache.get(kind)
    rows.value = cached ?? []
    loading.value = true // 有快取時仍在背景更新；沒有快取才顯示骨架（見 template 的 !rows.length）
    error.value = ''
    try {
        const res = await fetch(`${SERVER_URL}/api/gem-td/leaderboard${kind === 'relay' ? '?mode=relay' : ''}`, { signal: controller.signal, cache: 'no-cache' })
        const data = await res.json()
        if (token !== reqId) return
        if (!res.ok) throw new Error(data.error || '讀取失敗')
        cache.set(kind, data.rows)
        rows.value = data.rows
    } catch (e) {
        if (token !== reqId || e.name === 'AbortError') return
        if (!cached) rows.value = []
        error.value = e.message || '排行榜暫時無法讀取'
    } finally {
        if (token === reqId) loading.value = false
    }
}

onMounted(load)
onUnmounted(() => controller?.abort())
</script>
