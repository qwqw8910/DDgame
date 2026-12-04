<template>
    <!-- 結算：內容在中間捲動，主按鈕固定在卡片底部，不用捲到最下面才找得到 -->
    <div class="overlay gt-modal">
        <div class="flex max-h-full w-full max-w-[460px] flex-col border border-(--gt-line) bg-(--gt-surface) text-(--gt-text)">
            <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-6">
                <img :src="view.result.win ? RESULT_WIN_IMAGE : RESULT_LOSE_IMAGE" alt="" class="mx-auto block h-auto max-h-36 w-auto max-w-full object-contain" />
                <h2 class="m-0 font-sans text-4xl font-black text-(--gt-ink)">{{ resultTitle }}</h2>
                <p class="m-0">{{ resultText }}</p>
                <!-- 合作迷宮：血量與漏怪是全隊共用的，個人成績看下面的「隊伍貢獻」 -->
                <p v-if="coopRows.length" class="m-0 text-(--gt-muted)">全隊漏掉 {{ view.result.scores[0].leaked }} 隻。</p>
                <details v-if="coopRows.length" class="gt-fold" open>
                    <summary class="gt-heading !mb-1">隊伍貢獻<GemHeaderIcon name="chevron" class="gt-fold-arrow text-(--gt-muted)" /></summary>
                    <table class="w-full border-collapse text-center text-sm tabular-nums">
                        <thead><tr class="text-(--gt-muted)"><th class="py-1 text-left font-normal">玩家</th><th class="font-normal">擊殺金</th><th class="font-normal">擊殺</th><th class="font-normal">傷害</th><th class="font-normal">塔</th></tr></thead>
                        <tbody>
                            <tr v-for="r in coopRows" :key="r.id" class="border-t border-(--gt-line-soft) align-top">
                                <th scope="row" class="py-1 text-left font-semibold">
                                    <span class="flex items-center gap-1.5"><span class="size-2.5 shrink-0 rounded-full" :style="{ background: r.mark }" aria-hidden="true" /><span class="truncate">{{ nameOf(r.id) }}</span></span>
                                    <span class="mt-1 block h-1 w-full overflow-hidden rounded-full bg-(--gt-line-soft)" role="img" :aria-label="`傷害占全隊 ${Math.round(r.share * 100)}%`"><span class="block h-full rounded-full" :style="{ width: `${Math.round(r.share * 100)}%`, background: r.mark }" /></span>
                                </th>
                                <td v-for="k in ['killGold', 'kills', 'damage', 'towers']" :key="k" class="px-1 py-1 whitespace-nowrap" :class="r.s[k] > 0 && r.s[k] === coopMax[k] ? 'font-black text-(--gt-ink)' : ''" :title="r.s[k].toLocaleString()">{{ fmtBig(r.s[k]) }}</td>
                            </tr>
                        </tbody>
                    </table>
                </details>
                <ul v-else class="m-0 flex list-none flex-col gap-1 p-0">
                    <li v-for="s in view.result.scores" :key="s.id" class="flex justify-between gap-3">
                        <span class="truncate">{{ view.names?.[s.id] ?? '玩家' }}</span>
                        <span class="shrink-0 tabular-nums">{{ scoreText(s) }}</span>
                    </li>
                </ul>
                <p v-if="view.result.topTower && catalog" class="m-0 flex items-center gap-2">
                    <GemIcon :kind="view.result.topTower.kind" :level="view.result.topTower.level" :size="32" />
                    <span>最強的塔：{{ nameOf(view.result.topTower.owner) }} 的{{ topTowerName }}，打出 {{ view.result.topTower.damage.toLocaleString() }} 傷害</span>
                </p>

                <GemTestBoard :test="view.result.test" :names="view.names" />

                <details v-if="awardRows.length" class="gt-fold" open>
                    <summary class="gt-heading !mb-1">本局指標<GemHeaderIcon name="chevron" class="gt-fold-arrow text-(--gt-muted)" /></summary>
                    <ul class="m-0 flex list-none flex-col gap-1 p-0">
                        <li v-for="a in awardRows" :key="a.label" class="flex justify-between gap-3">
                            <span class="shrink-0 text-(--gt-muted)">{{ a.label }}</span>
                            <span class="min-w-0 truncate text-right">{{ a.text }}</span>
                        </li>
                    </ul>
                </details>

                <details v-if="view.result.relay" class="gt-fold">
                    <summary class="gt-heading !mb-1">分區統計<GemHeaderIcon name="chevron" class="gt-fold-arrow text-(--gt-muted)" /></summary>
                    <table class="w-full border-collapse text-center text-sm tabular-nums">
                        <thead><tr class="text-(--gt-muted)"><th class="py-1 text-left font-normal">區</th><th class="font-normal">擊殺</th><th class="font-normal">傳後援</th><th class="font-normal">補救</th><th class="font-normal">漏怪</th><th class="font-normal">傷害</th></tr></thead>
                        <tbody>
                            <tr v-for="z in view.result.relay.zones" :key="z.id" class="border-t border-(--gt-line-soft)">
                                <th scope="row" class="py-1 text-left font-semibold">P{{ z.index + 1 }} {{ nameOf(z.id) }}</th>
                                <td v-for="k in ['kills', 'handoff', 'relief', 'leaks', 'damage']" :key="k" :class="z[k] > 0 && z[k] === relayMax[k] ? 'font-black text-(--gt-ink)' : ''">{{ z[k].toLocaleString() }}</td>
                            </tr>
                        </tbody>
                    </table>
                </details>
            </div>
            <div class="flex flex-col gap-2 border-t border-(--gt-line-soft) p-4">
                <button v-if="isHost" class="gt-btn gt-btn--lamp" @click="emit('restart')">回大廳再來一局</button>
                <p v-else class="m-0 text-center text-(--gt-muted)">等房主開新的一局。</p>
                <button v-if="canJoin" class="gt-btn" @click="emit('join')">加入下一局</button>
            </div>
        </div>
    </div>
</template>

<script setup>
// ================================================================
//  甜點守衛戰 — 結算畫面：勝負、各人成績、合作迷宮隊伍貢獻、最強的塔、本局指標、環形接力分區統計
// ================================================================
import { computed } from 'vue'
import GemIcon from './GemIcon.vue'
import GemHeaderIcon from './GemHeaderIcon.vue'
import GemTestBoard from './GemTestBoard.vue'
import { PLAYER_MARKS, isSpecial, RESULT_WIN_IMAGE, RESULT_LOSE_IMAGE } from '../data/gems.js'

const props = defineProps({
    view: { type: Object, required: true },        // view.result 一定存在
    catalog: { type: Object, default: null },
    myId: { type: String, default: null },
    isHost: { type: Boolean, default: false },
    canJoin: { type: Boolean, default: false },    // 觀戰者可以加入下一局
})
const emit = defineEmits(['restart', 'join'])

const nameOf = id => props.view.names?.[id] ?? '玩家'

const resultTitle = computed(() => {
    const r = props.view.result
    if (!r.versus) return r.win ? '蛋糕守住了' : '蛋糕被搬光了'
    if (!r.win) return '沒有贏家'
    if (r.winnerIds.length > 1) return `${r.winnerIds.map(nameOf).join('、')} 並列第一`
    return r.winnerIds[0] === props.myId ? '你贏了' : `${nameOf(r.winnerIds[0])} 獲勝`
})

const resultText = computed(() => {
    const r = props.view.result
    if (r.versus) return r.win ? `打到第 ${r.wave} 波，最高還剩 ${r.lives} 點血。` : `撐到第 ${r.wave} 波。`
    return r.win ? `撐過全部 ${props.view.options.waves} 波，還剩 ${r.lives} 點血。` : `撐到第 ${r.wave} 波。`
})

const topTowerName = computed(() => {
    const t = props.view.result.topTower
    if (!t || !props.catalog) return ''
    if (isSpecial(t.kind)) return props.catalog.specials[t.kind].name
    return `Lv${t.level} ${props.catalog.levelNames[t.level - 1]}${props.catalog.gems[t.kind].name}`
})

// 合作迷宮：各人的擊殺金、擊殺、傷害、塔數與傷害占比（顏色與地圖上塔的顏色一致）；每欄最高的加粗
const coopRows = computed(() => {
    const v = props.view
    const scores = v.result.scores
    if (!scores?.length || scores[0].killGold === undefined) return []
    const total = scores.reduce((n, s) => n + s.damage, 0)
    return v.playerIds.map((id, i) => ({ id, mark: PLAYER_MARKS[i % PLAYER_MARKS.length], s: scores.find(s => s.id === id) })).filter(r => r.s).map(r => ({ ...r, share: total > 0 ? r.s.damage / total : 0 }))
})
// 大數字：百萬以上用精簡寫法（98.8M），不然傷害欄會擠到隔壁；完整數字放在 title
const fmtBig = n => (n >= 1e6 ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n) : n.toLocaleString())
const coopMax = computed(() => Object.fromEntries(['killGold', 'kills', 'damage', 'towers'].map(k => [k, Math.max(0, ...coopRows.value.map(r => r.s[k]))])))

// 環形接力的分區統計：每欄最高的格子加粗
const relayMax = computed(() => {
    const zones = props.view.result.relay?.zones ?? []
    return Object.fromEntries(['kills', 'handoff', 'relief', 'leaks', 'damage'].map(k => [k, Math.max(0, ...zones.map(z => z[k]))]))
})

// 本局指標：沒有人得獎的項目不顯示
const awardRows = computed(() => {
    const a = props.view.result.awards
    if (!a) return []
    const rows = []
    if (a.saver) rows.push({ label: '最會存錢', text: `${nameOf(a.saver.id)}（峰值 ${a.saver.value.toLocaleString()} 金）` })
    if (a.killer) rows.push({ label: '擊殺王', text: `${nameOf(a.killer.id)}（${a.killer.value.toLocaleString()} 殺）` })
    if (a.dealer) rows.push({ label: '輸出王', text: `${nameOf(a.dealer.id)}（${a.dealer.value.toLocaleString()} 傷）` })
    if (a.lifeBuyer) rows.push({ label: '最愛買命', text: `${nameOf(a.lifeBuyer.id)}（${a.lifeBuyer.value} 次）` })
    if (a.perfectIds.length) rows.push({ label: '完美防守', text: `${a.perfectIds.map(nameOf).join('、')}（零漏怪）` })
    if (a.leaker) rows.push({ label: '漏怪王', text: `${nameOf(a.leaker.id)}（漏 ${a.leaker.value} 隻）` })
    return rows
})

function scoreText(s) {
    const score = `${s.kills} 殺，${s.damage.toLocaleString()} 傷，漏 ${s.leaked}`
    if (!props.view.result.versus) return score
    return `${s.out ? `第 ${s.outWave} 波出局` : `♥ ${s.lives}`}，${score}`
}
</script>
