<!-- 題目模式與接龍模式的書寫＋揭曉 -->
<template>
    <template v-if="view.phase === 'writing'">
        <SwPrompt :kind="view.kind" :prompt="view.prompt" :prompt-index="view.promptIndex" :prompt-total="view.promptTotal"
            :attempt="view.attempt" :chain-start="view.options.mode === 'chain' && view.kind === 'prompt'" :used-words="usedWords"
            :prev-words="prevWords" :names="names" :my-id="myId" />
        <div class="game-card !p-4">
            <SwWriteBox :seconds="secondsLeft" :total="view.options.timerSeconds" :my-word="view.myWord"
                :can-write="isParticipant" :round="view.round" @submit="word => emit('submit', word)" />
        </div>
        <SwScoreboard :ids="participants" :scores="view.scores" :names="names" :my-id="myId" />
        <ul class="m-0 flex list-none flex-wrap justify-center gap-2 p-0" aria-label="送出狀態">
            <li v-for="id in participants" :key="id" class="badge transition-opacity"
                :class="view.submitted?.[id] ? 'badge-me' : 'opacity-60'">
                {{ view.submitted?.[id] ? '✅' : '✍️' }} {{ names[id] ?? '?' }}
            </li>
        </ul>
        <div class="flex flex-col gap-1">
            <div class="h-2 overflow-hidden rounded-full bg-border" role="progressbar" aria-label="送出進度"
                aria-valuemin="0" :aria-valuemax="participants.length" :aria-valuenow="sentCount">
                <div class="h-full rounded-full bg-success transition-[width] duration-300 motion-reduce:transition-none"
                    :style="{ width: `${participants.length ? (sentCount / participants.length) * 100 : 0}%` }"></div>
            </div>
            <p class="m-0 text-center text-sm text-body" aria-live="polite">
                已送出 <span class="tabular-nums">{{ sentCount }} / {{ participants.length }}</span>
                <b v-if="onlyMeLeft" class="ml-2 text-lemon">只剩你了！</b>
            </p>
        </div>
        <div v-if="isHost" class="text-center">
            <button class="btn-ghost-sm min-h-11" @click="emit('finish')">提前結算</button>
        </div>
    </template>

    <!-- ═════════ 揭曉 ═════════ -->
    <template v-else>
        <div class="game-card !p-4">
            <p class="m-0 mb-1 text-center text-xs text-label">{{ roundLabel(view) }}</p>
            <h2 class="m-0 mb-3 text-center text-lg text-heading">{{ lastRound.prompt ?? (lastRound.kind === 'chain' ? '接龍' : '終局挑戰') }}</h2>
            <SwRevealBoard :round="lastRound" :round-key="view.round" :ids="participants" :names="names" :my-id="myId"
                :my-reactions="view.myReactions" :can-react="isParticipant" @react="(targetId, emoji) => emit('react', targetId, emoji)"
                @done="flippedRound = view.round" />
        </div>
        <SwScoreboard :ids="participants" :scores="view.scores" :deltas="lastRound.points" :names="names" :my-id="myId" />
        <div class="flex flex-wrap items-center justify-center gap-2">
            <template v-if="isHost">
                <button class="btn-primary !w-auto !px-5" @click="emit('next-round')">
                    {{ view.nextStep ? '下一輪' : '看結算' }}<span v-if="flipped && autoSeconds > 0" class="tabular-nums">（{{ autoSeconds }}）</span>
                </button>
                <button v-if="view.nextStep" class="btn-ghost-sm min-h-11" @click="emit('finish')">提前結算</button>
            </template>
            <p v-else-if="!flipped" class="m-0 text-sm text-body">翻牌中…</p>
            <p v-else class="m-0 text-sm text-body">
                <span class="tabular-nums">{{ autoSeconds }}</span> 秒後{{ view.nextStep ? '進入下一輪' : '公布結算' }}
            </p>
        </div>
    </template>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useNow } from '../composables/useNow.js'
import { roundLabel } from '../data/constants.js'
import SwPrompt from './SwPrompt.vue'
import SwWriteBox from './SwWriteBox.vue'
import SwRevealBoard from './SwRevealBoard.vue'
import SwScoreboard from './SwScoreboard.vue'

const props = defineProps({
    view: { type: Object, required: true },
    names: { type: Object, required: true },
    myId: { type: String, default: null },
    participants: { type: Array, required: true },
    isParticipant: { type: Boolean, default: false },
    isHost: { type: Boolean, default: false },
})
const emit = defineEmits(['submit', 'react', 'next-round', 'finish'])

const lastRound = computed(() => props.view.rounds[props.view.rounds.length - 1])
const sentCount = computed(() => props.participants.filter(id => props.view.submitted?.[id]).length)
const onlyMeLeft = computed(() => props.isParticipant && !props.view.submitted?.[props.myId]
    && sentCount.value === props.participants.length - 1)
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
// 終局的線索：上一輪（已揭曉）每人寫的詞，更早的不顯示
const prevWords = computed(() => lastRound.value?.words ?? {})

const now = useNow()
const secondsLeft = computed(() => (props.view.roundEndsAt ? (props.view.roundEndsAt - now.value) / 1000 : 0))
const autoSeconds = computed(() => (props.view.autoNextAt ? Math.max(0, Math.ceil((props.view.autoNextAt - now.value) / 1000)) : 0))
</script>
