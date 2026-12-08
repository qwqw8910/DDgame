<template>
    <div class="flex flex-col gap-4">
        <!-- 房主提前結算 -->
        <p v-if="result.endReason === 'host'" class="m-0 text-center text-base text-ink-muted">
            房主提前結算 · 完成 {{ result.promptsDone }} {{ result.mode === 'chain' ? '輪' : '題' }}
        </p>

        <!-- 冠軍 -->
        <section :class="[tile, 'text-center']">
            <template v-if="result.winners.length">
                <SwArt name="fx-crown" :size="56" class="mx-auto" />
                <p class="m-0 text-base text-ink-faint">默契王{{ result.winners.length > 1 ? '（並列）' : '' }}</p>
                <p class="m-0 font-display text-3xl text-ink">{{ result.winners.map(id => names[id]).join('、') }}</p>
                <p class="m-0 mt-1 text-base text-ink-muted">{{ result.scores[result.winners[0]] }} 分</p>
            </template>
            <template v-else>
                <p class="m-0 font-display text-2xl text-ink">這局大家都沒想到一起</p>
                <p class="m-0 mt-1 text-base text-ink-muted">下次換個題目，說不定就有默契了</p>
            </template>
        </section>

        <!-- 你的這局 -->
        <section v-if="me" :class="tile" aria-labelledby="sw-me-title">
            <h3 id="sw-me-title" :class="sectionTitle">你的這局</h3>
            <dl class="m-0 mt-4 grid grid-cols-3 gap-3 max-sm:grid-cols-1">
                <div class="rounded-inset bg-fill px-4 py-3">
                    <dt class="text-base text-ink-faint">名次</dt>
                    <dd class="m-0 font-display text-2xl text-ink">{{ me.rankText }}</dd>
                </div>
                <div class="rounded-inset bg-fill px-4 py-3">
                    <dt class="text-base text-ink-faint">最佳拍檔</dt>
                    <dd class="m-0 text-lg text-ink">{{ me.partner ? `${names[me.partner.id]}（${me.partner.value}%）` : '還沒遇到同頻的人' }}</dd>
                </div>
                <div class="rounded-inset bg-fill px-4 py-3">
                    <dt class="text-base text-ink-faint">默契指數</dt>
                    <dd class="m-0 font-display text-2xl tabular-nums text-ink">{{ result.chemistry[myId] }}%</dd>
                </div>
            </dl>
        </section>

        <section v-if="result.mode === 'chain'" :class="[tile, 'text-center']">
            <p class="m-0 text-lg text-ink">
                接龍：{{ result.allSameAt ? `第 ${result.allSameAt} 輪全員同詞通關！` : `${result.promptsDone} 輪都沒有全員同詞` }}
            </p>
        </section>

        <!-- 終局挑戰 -->
        <section v-if="result.converge" :class="[tile, 'text-center']">
            <p class="m-0 text-lg text-ink">
                終局挑戰：{{ result.converge.success ? `第 ${result.converge.attempt} 次全員同詞！` : '沒有收斂成功' }}
            </p>
        </section>

        <!-- 排行 -->
        <section :class="tile" aria-labelledby="sw-rank-title">
            <h3 id="sw-rank-title" :class="[sectionTitle, 'mb-3']">分數榜</h3>
            <ol class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="(id, i) in result.ranking" :key="id" class="flex items-center gap-2 text-base">
                    <span class="w-6 shrink-0 text-center text-ink-muted">{{ i + 1 }}</span>
                    <span class="w-20 shrink-0 truncate text-ink">{{ names[id] }}</span>
                    <span class="h-2.5 flex-1 overflow-hidden rounded-full bg-fill">
                        <span class="block h-full rounded-full bg-brand" :style="{ width: `${maxScore ? (result.scores[id] / maxScore) * 100 : 0}%` }"></span>
                    </span>
                    <span class="w-10 shrink-0 text-right tabular-nums text-ink">{{ result.scores[id] }}</span>
                </li>
            </ol>
        </section>

        <!-- 零題：沒有默契資料 -->
        <section v-if="!hasData" :class="[tile, 'text-center']">
            <p class="m-0 text-lg text-ink">還沒完成任何題目，沒有默契資料</p>
        </section>

        <!-- 最佳拍檔 -->
        <section v-if="hasData && result.bestPairs.length" :class="tile" aria-labelledby="sw-best-title">
            <h3 id="sw-best-title" :class="[sectionTitle, 'mb-3 flex items-center gap-1.5']"><SwArt name="fx-heart" fallback="💘" />最佳拍檔</h3>
            <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="(p, i) in result.bestPairs" :key="p.a + p.b" class="flex items-center gap-3">
                    <img v-if="!broken[tierOf(p.tierId).badge]" :src="badgeUrl(tierOf(p.tierId).badge)" alt="" width="48" height="48"
                        class="h-12 w-12 shrink-0 object-contain" @error="broken[tierOf(p.tierId).badge] = true" />
                    <span v-else class="grid h-12 w-12 shrink-0 place-items-center text-3xl" aria-hidden="true">{{ tierOf(p.tierId).emoji }}</span>
                    <div>
                        <p class="m-0 text-lg text-ink">{{ names[p.a] }} × {{ names[p.b] }}</p>
                        <p class="m-0 text-base text-ink-muted">{{ tierOf(p.tierId).title }}・{{ p.total }} 題中有 {{ p.count }} 題同詞</p>
                    </div>
                    <SwArt v-if="i === 0" name="fx-thread" :size="48" class="ml-auto" />
                </li>
            </ul>
        </section>

        <!-- 頭號死對頭 -->
        <section v-if="hasData && result.worstPairs.length" :class="tile" aria-labelledby="sw-worst-title">
            <h3 id="sw-worst-title" :class="[sectionTitle, 'mb-3 flex items-center gap-1.5']"><SwArt name="fx-broken" fallback="💔" />頭號死對頭</h3>
            <ul class="m-0 flex list-none flex-col gap-1 p-0">
                <li v-for="(p, i) in result.worstPairs" :key="p.a + p.b" class="text-ink"
                    :class="i === 0 ? 'text-xl' : 'text-base'">
                    {{ names[p.a] }} × {{ names[p.b] }}
                    <span class="text-base text-ink-faint">（{{ p.count }}/{{ p.total }} 題同詞）</span>
                </li>
            </ul>
        </section>

        <!-- 其他頭銜 -->
        <section v-if="result.unique || result.laugh" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div v-if="result.unique" :class="[tile, 'text-center']">
                <img v-if="!broken['badge-unique']" :src="badgeUrl('badge-unique')" alt="" width="64" height="64"
                    class="mx-auto h-16 w-16 object-contain" @error="broken['badge-unique'] = true" />
                <p v-else class="m-0 text-5xl leading-[4rem]" aria-hidden="true">🦄</p>
                <p class="m-0 text-base text-ink-faint">🦄 最特別（獨一無二 {{ result.unique.count }} 次）</p>
                <p class="m-0 text-lg text-ink">{{ result.unique.playerIds.map(id => names[id]).join('、') }}</p>
            </div>
            <div v-if="result.laugh" :class="[tile, 'text-center']">
                <img v-if="!broken['badge-outlier']" :src="badgeUrl('badge-outlier')" alt="" width="64" height="64"
                    class="mx-auto h-16 w-16 object-contain" @error="broken['badge-outlier'] = true" />
                <p v-else class="m-0 text-5xl leading-[4rem]" aria-hidden="true">🤣</p>
                <p class="m-0 text-base text-ink-faint">🤣 離譜王（被笑 {{ result.laugh.count }} 次）</p>
                <p class="m-0 text-lg text-ink">{{ result.laugh.playerIds.map(id => names[id]).join('、') }}</p>
            </div>
        </section>

        <!-- 個人默契指數 -->
        <section v-if="hasData" :class="tile" aria-labelledby="sw-chem-title">
            <h3 id="sw-chem-title" :class="[sectionTitle, 'mb-3']">個人默契指數</h3>
            <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="id in chemistryRanking" :key="id" class="flex items-center gap-2 text-base">
                    <span class="flex w-24 shrink-0 items-center gap-1 text-ink-muted">
                        <span class="truncate">{{ names[id] }}</span>
                        <SwArt v-if="topChemistry > 0 && result.chemistry[id] === topChemistry" name="badge-magnet" />
                    </span>
                    <span class="h-2.5 flex-1 overflow-hidden rounded-full bg-fill">
                        <span class="block h-full rounded-full bg-neon-rose" :style="{ width: `${result.chemistry[id]}%` }"></span>
                    </span>
                    <span class="w-10 shrink-0 text-right tabular-nums text-ink">{{ result.chemistry[id] }}%</span>
                </li>
            </ul>
        </section>

        <!-- 兩兩默契 -->
        <details v-if="hasData" :class="tile">
            <summary :class="[sectionTitle, 'cursor-pointer']">兩兩默契</summary>
            <div class="mt-4"><SwPairMatrix :matrix="result.matrix" :ids="ids" :names="names" :my-id="myId" /></div>
        </details>

        <div class="flex justify-center">
            <button type="button" :class="secondaryBtn" @click="copy">{{ copied ? '已複製' : '複製結果' }}</button>
        </div>
    </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { badgeUrl, tierOf } from '../data/constants.js'
import { copyText } from '../data/copyText.js'
import { secondaryBtn, sectionTitle, tile } from '../data/ui.js'
import SwPairMatrix from './SwPairMatrix.vue'
import SwArt from './SwArt.vue'

const props = defineProps({
    result: { type: Object, required: true },
    names: { type: Object, required: true },
    myId: { type: String, default: '' },
})

// 徽章載入失敗就改顯示 emoji，不留破圖
const broken = reactive({})

// 已離場者不進榜
const ids = computed(() => Object.keys(props.result.chemistry))
const hasData = computed(() => props.result.promptsDone > 0)
const maxScore = computed(() => Math.max(0, ...Object.values(props.result.scores)))
const chemistryRanking = computed(() => [...ids.value].sort((a, b) => props.result.chemistry[b] - props.result.chemistry[a]))
// 默契指數最高者（可並列）掛磁鐵
const topChemistry = computed(() => Math.max(0, ...Object.values(props.result.chemistry)))

// 名次：並列寫「並列第 n 名」
function rankTextOf(id) {
    const s = props.result.scores
    const others = props.result.ranking.filter(x => x !== id)
    return `${others.some(x => s[x] === s[id]) ? '並列' : ''}第 ${1 + others.filter(x => s[x] > s[id]).length} 名`
}
// 最佳拍檔：矩陣中含我、同詞比例最高且大於 0 的那一位
function partnerOf(id) {
    let best = null
    for (const p of props.result.matrix) {
        if (p.a !== id && p.b !== id) continue
        if (p.value > 0 && (!best || p.value > best.value)) best = { id: p.a === id ? p.b : p.a, value: p.value }
    }
    return best
}
const me = computed(() => {
    if (!hasData.value || !props.myId || !(props.myId in props.result.scores)) return null
    return { rankText: rankTextOf(props.myId), partner: partnerOf(props.myId) }
})

const copied = ref(false)
async function copy() {
    const r = props.result
    const lines = ['【同詞相遇】']
    if (r.winners.length) lines.push(`默契王：${r.winners.map(id => props.names[id]).join('、')}（${r.scores[r.winners[0]]} 分）`)
    const best = hasData.value ? r.bestPairs[0] : null
    if (best) lines.push(`最佳拍檔：${props.names[best.a]} × ${props.names[best.b]}（${best.value}%）`)
    if (props.myId in r.scores) lines.push(`我：${rankTextOf(props.myId)}`)
    if (await copyText(lines.join('\n'), '複製結果：')) {
        copied.value = true
        setTimeout(() => { copied.value = false }, 2000)
    }
}
</script>
