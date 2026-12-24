<template>
    <!-- 上排（階段｜題目｜倒數）→ 玩家卡片 Grid → 底部輸入欄 -->
    <div class="cs-game-layout" :class="{ 'cs-game-layout--compact': isCompact }">
        <div class="cs-right-area">
            <div class="cs-question-row">
                <CsPhaseCard :state="state" :players="players" :is-hint-phase="isHintPhase"
                    :is-answer-phase="isAnswerPhase" :guess-submitted="guessSubmitted" />
                <CsQuestionCard :state="state" />
                <CsTimerRing :seconds="activeTimer" />
            </div>

            <CsPlayersGrid :state="state" :players="players" :my-player-id="roomState.myPlayerId"
                :is-player-guesser="isPlayerGuesser" :is-hint-phase="isHintPhase" :compact="isCompact"
                :hints="hints" @react="game.sendReaction" />

            <!-- ── 間諜面板（僅間諜本人看得到）── -->
            <CsSpyPanel v-if="state.spy.isSpy && (isHintPhase || isAnswerPhase)" :spy="state.spy"
                :can-use="state.status === 'round1'" :players="players" :my-player-id="roomState.myPlayerId"
                @use="game.activateSpy" />

            <!-- ── 底部輸入欄 ── -->
            <CsGuessBar v-if="state.isGuesser && isAnswerPhase" ref="guessBarRef" v-model="guessInput"
                :word-length="state.wordLength || 0" :is-first-round="state.status === 'round1-result'"
                :timer="guessTimer" :submitted="guessSubmitted" @submit="sendGuess" />
            <CsHintBar v-if="!state.isGuesser && isHintPhase" ref="hintBarRef" v-model="hintInput"
                :max-chars="maxHintChars" :word="state.currentWord?.word ?? ''" :timer="state.timerRemaining"
                :error="hintError" :submitted="hintSubmitted" :can-submit="canSubmitHint"
                @input="validateHint" @submit="sendHint" />
            <CsRevealBar v-if="state.status === 'revealing'" :correct="!!state.guessResult?.correct"
                :guesser-name="currentGuesserName" :is-host="roomState.isHost" :skipped="state.skipped"
                :collisions="hints.collisionList.value" @next="emit('next')" />
        </div>
    </div>
</template>

<script setup>
// 默契字囊團 — 遊戲進行中的畫面；狀態由房間頁的 composable 提供，這裡只負責排版
import { computed } from 'vue'
import CsPhaseCard from './CsPhaseCard.vue'
import CsQuestionCard from './CsQuestionCard.vue'
import CsTimerRing from './CsTimerRing.vue'
import CsPlayersGrid from './CsPlayersGrid.vue'
import CsSpyPanel from './CsSpyPanel.vue'
import CsGuessBar from './CsGuessBar.vue'
import CsHintBar from './CsHintBar.vue'
import CsRevealBar from './CsRevealBar.vue'

const props = defineProps({
    game: { type: Object, required: true },     // useCharacterStorm()
    phase: { type: Object, required: true },    // useCsPhase()
    inputs: { type: Object, required: true },   // useCsInputs()
    hints: { type: Object, required: true },    // useCsHints()
})
const emit = defineEmits(['next'])

// 13 人以上改用緊湊排版：電腦版 4 欄、不捲動
const COMPACT_MIN_PLAYERS = 13

const { state, roomState, playersWithRoles: players } = props.game
const {
    isHintPhase, isAnswerPhase, isPlayerGuesser, currentGuesserName, guessTimer, activeTimer,
} = props.phase
const {
    hintInput, hintError, hintBarRef, maxHintChars, hintSubmitted, canSubmitHint, validateHint, sendHint,
    guessInput, guessSubmitted, guessBarRef, sendGuess,
} = props.inputs
const isCompact = computed(() => players.value.length >= COMPACT_MIN_PLAYERS)
</script>
