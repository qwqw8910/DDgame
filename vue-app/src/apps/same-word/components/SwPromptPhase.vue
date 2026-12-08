<!-- 題目模式與接龍模式的書寫＋揭曉 -->
<template>
    <template v-if="view.phase === 'writing'">
        <SwPrompt :kind="view.kind" :prompt="view.prompt" :prompt-index="view.promptIndex"
            :attempt="view.attempt" :chain-start="view.options.mode === 'chain' && view.kind === 'prompt'" :used-words="usedWords"
            :prev-words="prevWords" :clue-note="clue.note" :fallback-prompt="clue.fallbackPrompt" :names="names" :my-id="myId" />
        <div :class="tile">
            <SwWriteBox :ends-at="view.roundEndsAt" :now="now" :total="view.options.timerSeconds" :my-word="view.myWord"
                :can-write="isParticipant" :round="view.round" :used-words="usedWords" :server-error="serverError"
                @submit="word => emit('submit', word)" @clear-error="emit('clear-error')" />
        </div>
        <SwScoreboard :ids="participants" :scores="view.scores" :names="names" :my-id="myId" />
        <ul class="m-0 flex list-none flex-wrap justify-center gap-2 p-0" aria-label="送出狀態">
            <li v-for="id in participants" :key="id" class="rounded-full px-3 py-1 text-base transition-opacity"
                :class="statusClass(id)">
                {{ statusIcon(id) }} {{ names[id] ?? '?' }}<span v-if="status(id) === 'offline'">（斷線）</span>
            </li>
        </ul>
        <div class="flex flex-col gap-1">
            <div class="h-2 overflow-hidden rounded-full bg-fill" role="progressbar" aria-label="送出進度"
                aria-valuemin="0" :aria-valuemax="participants.length" :aria-valuenow="sentCount">
                <div class="h-full rounded-full bg-success transition-[width] duration-300 motion-reduce:transition-none"
                    :style="{ width: `${participants.length ? (sentCount / participants.length) * 100 : 0}%` }"></div>
            </div>
            <p class="m-0 text-center text-base text-ink-muted" aria-live="polite">
                已送出 <span class="tabular-nums">{{ sentCount }} / {{ participants.length }}</span>
                <span v-if="offlineCount">（{{ offlineCount }} 人斷線）</span>
                <b v-if="onlyMeLeft" class="ml-2 font-medium text-warning-ink">只剩你了！</b>
            </p>
        </div>
        <div v-if="isHost" class="text-center">
            <button type="button" :class="ghostBtn" @click="emit('finish')">提前結算</button>
        </div>
    </template>

    <!-- ═════════ 揭曉 ═════════ -->
    <template v-else>
        <div :class="tile">
            <h2 class="m-0 mb-4 text-center font-display text-2xl font-normal text-ink">{{ lastRound.prompt ?? (lastRound.kind === 'chain' ? '接龍' : '終局挑戰') }}</h2>
            <SwRevealBoard :round="lastRound" :round-key="view.round" :ids="participants" :names="names" :my-id="myId"
                :my-reactions="view.myReactions" :can-react="isParticipant" @react="(targetId, emoji) => emit('react', targetId, emoji)"
                @done="flippedRound = view.round" />
        </div>
        <p v-if="isParticipant" class="m-0 text-center text-base text-ink-muted" aria-live="polite">
            你這輪 <b class="font-medium tabular-nums" :class="myDelta > 0 ? 'text-success-text' : 'text-ink'">+{{ myDelta }}</b>，目前{{ myRankText }}
        </p>
        <SwScoreboard :ids="participants" :scores="view.scores" :deltas="lastRound.points" :names="names" :my-id="myId" />
        <div class="flex flex-wrap items-center justify-center gap-2">
            <template v-if="isHost">
                <button type="button" :class="primaryBtn" :disabled="!flipped" @click="emit('next-round')">
                    <template v-if="flipped">{{ view.nextStep ? '下一輪' : '看結算' }}<span v-if="autoSeconds > 0" class="tabular-nums">（{{ autoSeconds }}）</span></template>
                    <template v-else>翻牌中…</template>
                </button>
                <button v-if="view.nextStep" type="button" :class="ghostBtn" @click="emit('finish')">提前結算</button>
            </template>
            <p v-else-if="!flipped" class="m-0 text-base text-ink-muted">翻牌中…</p>
            <p v-else class="m-0 text-base text-ink-muted">
                <span class="tabular-nums">{{ autoSeconds }}</span> 秒後{{ view.nextStep ? '進入下一輪' : '公布結算' }}
            </p>
        </div>
    </template>

    <!-- 中途加入的觀戰者：回顧前面幾題發生了什麼（預設收合） -->
    <SwRoundHistory v-if="!isParticipant && view.rounds.length" :rounds="view.rounds" :names="names" :my-id="myId" collapsed />
</template>

<script setup>
import { computed, ref } from 'vue'
import { useNow } from '../composables/useNow.js'
import { ghostBtn, primaryBtn, tile } from '../data/ui.js'
import SwPrompt from './SwPrompt.vue'
import SwWriteBox from './SwWriteBox.vue'
import SwRevealBoard from './SwRevealBoard.vue'
import SwScoreboard from './SwScoreboard.vue'
import SwRoundHistory from './SwRoundHistory.vue'

const props = defineProps({
    view: { type: Object, required: true },
    names: { type: Object, required: true },
    myId: { type: String, default: null },
    participants: { type: Array, required: true },
    isParticipant: { type: Boolean, default: false },
    isHost: { type: Boolean, default: false },
    serverError: { type: String, default: '' },
})
const emit = defineEmits(['submit', 'react', 'next-round', 'finish', 'clear-error'])

const lastRound = computed(() => props.view.rounds[props.view.rounds.length - 1])
const online = computed(() => props.view.online ?? {})
const sentCount = computed(() => props.participants.filter(id => props.view.submitted?.[id]).length)
const onlyMeLeft = computed(() => props.isParticipant && !props.view.submitted?.[props.myId]
    && sentCount.value === props.participants.length - 1)
// 送出狀態：已送出／斷線（沒送出而且不在線）／書寫中
const status = id => (props.view.submitted?.[id] ? 'sent' : online.value[id] === false ? 'offline' : 'writing')
const statusIcon = id => ({ sent: '✅', offline: '📴', writing: '✍️' })[status(id)]
const statusClass = id => ({ sent: 'bg-brand-soft text-ink', offline: 'bg-fill text-ink-faint opacity-70', writing: 'bg-fill text-ink-muted' })[status(id)]
const offlineCount = computed(() => props.participants.filter(id => online.value[id] === false).length)

// 揭曉：我這輪加幾分、目前第幾名（並列寫「並列第 n 名」）
const myDelta = computed(() => lastRound.value?.points?.[props.myId] ?? 0)
const myRankText = computed(() => {
    const mine = props.view.scores[props.myId] ?? 0
    const others = props.participants.filter(id => id !== props.myId)
    const rank = 1 + others.filter(id => (props.view.scores[id] ?? 0) > mine).length
    const tied = others.some(id => (props.view.scores[id] ?? 0) === mine)
    return `${tied ? '並列' : ''}第 ${rank} 名`
})

// 揭曉倒數等翻牌播完才顯示
const flippedRound = ref(0)
const flipped = computed(() => flippedRound.value === props.view.round)
// 接龍：前面各輪出現過的詞（不能再寫），不分大小寫去重
const usedWords = computed(() => {
    if (props.view.options.mode !== 'chain') return []
    const m = new Map()
    props.view.rounds.forEach(r => Object.values(r.words).forEach(w => { if (w && !m.has(w.toLowerCase())) m.set(w.toLowerCase(), w) }))
    return [...m.values()]
})
// 接龍／終局的線索：最近一輪「至少有一個詞」的輪次；上一輪全空就沿用更早的，都沒有就退回題目
const clue = computed(() => {
    const rounds = props.view.rounds
    const hasWord = r => Object.values(r.words).some(Boolean)
    let idx = -1
    for (let i = rounds.length - 1; i >= 0; i--) { if (hasWord(rounds[i])) { idx = i; break } }
    if (idx >= 0) {
        return {
            words: rounds[idx].words,
            note: idx === rounds.length - 1 ? '' : `上一輪沒有人寫，沿用第 ${idx + 1} 輪的詞`,
            fallbackPrompt: null,
        }
    }
    const prompts = rounds.filter(r => r.kind === 'prompt' && r.prompt)
    const pick = props.view.kind === 'converge' ? prompts[prompts.length - 1] : prompts[0]
    return { words: {}, note: '大家都還沒寫過詞，先從題目想', fallbackPrompt: pick?.prompt ?? null }
})
const prevWords = computed(() => clue.value.words)

const now = useNow()
const autoSeconds = computed(() => (props.view.autoNextAt ? Math.max(0, Math.ceil((props.view.autoNextAt - now.value) / 1000)) : 0))
</script>
