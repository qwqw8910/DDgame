<template>
    <div
        :class="['game-card shrink-0 text-center animate-pop-in', result.winner === 'good' ? '[border-color:var(--color-success)]' : '[border-color:var(--color-neon-rose)]']"
        role="status">
        <div class="text-5xl mb-1">{{ { good: '🎉', killer: '😈', bomber: '💥' }[result.winner] }}</div>
        <h2 class="neon-heading text-2xl m-0 mb-1">{{ TEAM_NAMES[result.winner] }}獲勝！</h2>
        <p class="m-0 text-label">{{ reason }}</p>
        <p v-if="!isSpectator" class="mt-2 mb-0 font-semibold"
            :class="iWon ? 'text-success-text' : 'text-ruby'">
            {{ iWon ? '你贏了 +1 勝場' : '這局你輸了' }}
        </p>
    </div>
</template>

<script setup>
import { TEAM_NAMES } from '../data/constants.js'

defineProps({ result: Object, reason: String, isSpectator: Boolean, iWon: Boolean })
</script>
