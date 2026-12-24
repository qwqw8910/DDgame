<template>
    <div class="game-card cs-question-card">
        <div class="cs-question-meta">
            <p class="cs-card-label" style="margin:0">{{ hidden ? '猜猜看' : '題目' }}</p>
            <span v-if="state.currentWord?.category && !state.isGuesser" class="cs-question-meta__item">
                {{ state.currentWord.category }}</span>
            <span v-if="state.currentWord?.author && !state.isGuesser" class="cs-question-meta__item">
                · 出題 {{ state.currentWord.author }}</span>
        </div>
        <!-- 猜題者：揭曉前只看到空格牌 -->
        <template v-if="hidden">
            <div :key="`blank-${state.wordLength}`" class="cs-question-tiles">
                <span v-for="n in (state.wordLength || 1)" :key="n"
                    class="cs-tile cs-tile--lg cs-tile--blank cs-tile--drop" :style="{ '--i': n }">?</span>
            </div>
            <p v-if="state.wordLength" class="cs-question-sub">共 {{ state.wordLength }} 個字</p>
        </template>
        <!-- 提示者 / 揭曉：字牌依序翻開 -->
        <div v-else :key="`word-${state.currentWord?.word ?? ''}`" class="cs-question-tiles">
            <template v-if="state.currentWord?.word">
                <span v-for="(c, i) in [...state.currentWord.word]" :key="i"
                    class="cs-tile cs-tile--lg cs-tile--flip" :style="{ '--i': i }">{{ c }}</span>
            </template>
            <span v-else class="cs-tile cs-tile--lg cs-tile--back">?</span>
        </div>
    </div>
</template>

<script setup>
// 默契字囊團 — 中上題目卡
import { computed } from 'vue'

const props = defineProps({ state: { type: Object, required: true } })
const hidden = computed(() => props.state.isGuesser && props.state.status !== 'revealing')
</script>
