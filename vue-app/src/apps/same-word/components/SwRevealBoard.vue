<template>
    <div class="flex flex-col gap-4">
        <!-- 本輪結果橫幅（全部翻完才出現） -->
        <Transition enter-active-class="transition duration-500 ease-[cubic-bezier(.3,1.4,.5,1)] motion-reduce:transition-none"
            enter-from-class="opacity-0 scale-75">
            <p v-if="done && banner" class="m-0 flex items-center justify-center gap-2 rounded-inset bg-brand-soft px-3 py-2 text-center text-lg font-medium text-ink">
                <SwArt v-if="bannerArt" :key="bannerArt" :name="bannerArt" :size="40" />{{ banner }}
            </p>
        </Transition>

        <p v-if="canReact && !iHaveWord" class="m-0 text-center text-base text-ink-faint">這輪你沒送出，不能貼表情</p>

        <!-- 詞卡：同一組永遠相鄰；落單的先翻，最大的同詞組最後翻 -->
        <TransitionGroup tag="div" class="flex flex-wrap justify-center gap-2"
            enter-active-class="transition duration-500 ease-[cubic-bezier(.3,1.4,.5,1)] motion-reduce:transition-none"
            enter-from-class="opacity-0 scale-75 -rotate-6">
            <div v-for="card in visible" :key="card.key" class="flex"
                :class="card.wide ? 'basis-full' : 'basis-[calc(50%-0.25rem)] sm:basis-[calc(33.333%-0.375rem)]'">
                <!-- 群組卡：詞只寫一次，下面列組員 -->
                <div v-if="card.ids.length >= 2" role="group" :aria-label="`${card.ids.length} 人同詞：${card.word}`"
                    class="flex w-full flex-col items-center gap-1 rounded-inset border-2 p-2 text-center"
                    :class="{ 'sw-group-pop': card.ids.length === topSize }"
                    :style="{ borderColor: card.color, background: `color-mix(in srgb, ${card.color} 14%, transparent)` }">
                    <span class="max-w-full break-all font-display font-normal leading-tight text-ink"
                        :class="round.allSame ? 'text-5xl py-2' : 'text-3xl'">{{ card.word }}</span>
                    <span class="text-base text-ink-muted">{{ card.ids.length }} 人同心</span>
                    <ul class="m-0 mt-1 grid w-full list-none gap-2 p-0" :class="card.wide ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1'">
                        <li v-for="id in card.ids" :key="id" class="flex">
                            <SwReactTarget v-bind="targetProps(id)" badge-class="-top-2.5 -right-1"
                                class="flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-raised px-2 text-base"
                                @react="emoji => emit('react', id, emoji)">
                                <span class="min-w-0 truncate text-ink">{{ nameOf(id) }}</span>
                                <b v-if="round.points[id] > 0" class="shrink-0 tabular-nums text-success-text">+{{ round.points[id] }}</b>
                            </SwReactTarget>
                        </li>
                    </ul>
                </div>
                <!-- 單張小卡：落單或沒送出 -->
                <SwReactTarget v-else v-bind="targetProps(card.ids[0])" badge-class="bottom-1 right-1"
                    class="flex min-h-28 flex-col items-center justify-center gap-1 rounded-inset bg-fill px-2 pt-2 pb-7 text-center shadow-[inset_0_0_0_1px_var(--color-hairline)]"
                    @react="emoji => emit('react', card.ids[0], emoji)">
                    <span class="max-w-full truncate text-base text-ink-faint">{{ nameOf(card.ids[0]) }}</span>
                    <span class="max-w-full break-all font-display text-2xl font-normal text-ink">{{ card.word || '—' }}</span>
                    <span v-if="round.lone.includes(card.ids[0])" class="text-base text-ink-muted">🦄 獨一無二</span>
                    <b v-if="round.points[card.ids[0]] > 0" class="absolute right-1.5 top-1 text-base tabular-nums text-success-text">+{{ round.points[card.ids[0]] }}</b>
                </SwReactTarget>
            </div>
        </TransitionGroup>
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { GROUP_COLORS, ALL_SAME_BONUS } from '../data/constants.js'
import { useSameWordSfx } from '../composables/useSameWordSfx.js'
import SwArt from './SwArt.vue'
import SwReactTarget from './SwReactTarget.vue'

const props = defineProps({
    round: { type: Object, required: true },
    roundKey: { type: Number, required: true },       // 換輪時重新播放翻牌
    ids: { type: Array, required: true },
    names: { type: Object, required: true },
    myId: { type: String, default: '' },
    myReactions: { type: Object, default: () => ({}) },
    canReact: { type: Boolean, default: false },
})
const emit = defineEmits(['react', 'done'])

const iHaveWord = computed(() => !!props.round.words[props.myId])
const nameOf = id => `${props.names[id] ?? '?'}${id === props.myId ? '（我）' : ''}`

// 自己、沒送出的詞不能貼；自己這輪沒送出（伺服器也會拒絕）或觀戰中同樣不開選單
const targetProps = id => ({
    label: `${nameOf(id)}：${props.round.words[id] || '未送出'}`,
    canReact: props.canReact && !!props.round.words[props.myId] && id !== props.myId && !!props.round.words[id],
    counts: props.round.reactions?.[id] ?? {},
    mine: props.myReactions[id] ?? null,
})

// 一張卡＝一個同詞組、一個落單的人，或一個沒送出的人。
// 排序：落單 → 小組 → 大組（同大小依組別），沒送出的墊底
const cards = computed(() => {
    const grouped = props.round.groups
        .map((members, index) => ({ index, ids: members.filter(id => props.ids.includes(id)) }))
        .filter(g => g.ids.length)
        .sort((a, b) => (a.ids.length - b.ids.length) || (a.index - b.index))
        .map(g => ({
            key: `g${g.index}`,
            ids: g.ids,
            word: props.round.words[g.ids[0]],
            color: GROUP_COLORS[g.index % GROUP_COLORS.length],
            wide: g.ids.length >= 4 || (props.round.allSame && g.ids.length >= 2),
        }))
    const empty = props.ids.filter(id => !props.round.words[id]).map(id => ({ key: `e${id}`, ids: [id], word: '', wide: false }))
    return [...grouped, ...empty]
})
const topSize = computed(() => Math.max(2, ...cards.value.map(c => c.ids.length)))

// ── 翻牌與音效 ───────────────────────────────────────────────────
const { playSfx, playAt, haptic } = useSameWordSfx()
const shown = ref(0)
const visible = computed(() => cards.value.slice(0, shown.value))
const done = computed(() => shown.value >= cards.value.length)
const hasGroup = computed(() => cards.value.some(c => c.ids.length >= 2))

function finish(delay) {
    if (props.round.allSame) { playAt('cheer', delay); haptic([60, 40, 60, 40, 120]) }
    else if (!hasGroup.value) playAt('miss', delay)
    emit('done')
}

let _timer = null
function play() {
    clearInterval(_timer)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
        shown.value = cards.value.length
        if (hasGroup.value && !props.round.allSame) playSfx('group', { size: topSize.value })
        finish(0)
        return
    }
    shown.value = 0
    const step = Math.max(180, Math.min(450, 2400 / Math.max(1, cards.value.length)))
    _timer = setInterval(() => {
        const card = cards.value[shown.value]
        shown.value += 1
        if (card) {
            playSfx('flip')
            if (card.ids.length >= 2) playAt('group', 0.07, { size: card.ids.length })
        }
        if (done.value) { clearInterval(_timer); finish(0.35) }
    }, step)
}
watch(() => props.roundKey, play)
onMounted(play)
onUnmounted(() => clearInterval(_timer))

// 橫幅配圖：全員同詞放閃光，沒有人想到一起放孤狼
const bannerArt = computed(() => {
    const r = props.round
    if (r.allSame) return 'fx-sparkle'
    return r.kind !== 'converge' && !r.groups.some(g => g.length >= 2) ? 'badge-loner' : ''
})
const banner = computed(() => {
    const r = props.round
    if (r.kind === 'converge') {
        const pts = Math.max(0, ...Object.values(r.points))
        return r.allSame ? `🎯 合作成功！全場 +${pts}` : '這次沒有收斂'
    }
    if (r.allSame) return r.kind === 'chain' ? `🎉 接龍通關！全員同詞，每人再 +${ALL_SAME_BONUS}` : `🎉 心電感應！全員同詞，每人再 +${ALL_SAME_BONUS}`
    if (!r.groups.some(g => g.length >= 2)) return '這題沒有人想到一起…'
    return ''
})
</script>

<style scoped>
/* 最大的同詞組翻出來時放大回彈 */
@media (prefers-reduced-motion: no-preference) {
    .sw-group-pop { animation: sw-group-pop 0.65s ease-out 0.12s both; }
}
@keyframes sw-group-pop {
    40% { transform: scale(1.09); }
    70% { transform: scale(0.97); }
}
</style>
