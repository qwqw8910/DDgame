<template>
    <div
        :class="['game-card shrink-0 text-center animate-pop-in', result.winner === 'good' ? '[border-color:var(--color-success)]' : '[border-color:var(--color-neon-rose)]']"
        role="status">
        <div class="text-5xl mb-1">{{ { good: '🎉', killer: '😈', bomber: '💥' }[result.winner] }}</div>
        <h2 class="neon-heading text-2xl m-0 mb-1">{{ TEAM_NAMES[result.winner] }}獲勝！</h2>
        <!-- 第一行只放「為什麼贏」，真相逐項列在下面 -->
        <p class="m-0 text-label">{{ reason.headline }}</p>
        <dl class="mx-auto mb-0 mt-3 grid max-w-sm grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-left text-sm">
            <template v-for="row in reason.rows" :key="row.label">
                <dt class="whitespace-nowrap text-label"><span aria-hidden="true">{{ row.icon }}</span> {{ row.label }}</dt>
                <dd class="m-0 text-heading">{{ row.value }}</dd>
            </template>
        </dl>
        <p v-if="!isSpectator" class="mt-3 mb-0 font-semibold"
            :class="iWon ? 'text-success-text' : 'text-ruby'">
            {{ iWon ? '你贏了 +1 勝場' : '這局你輸了' }}
        </p>
    </div>
</template>

<script setup>
import { TEAM_NAMES } from '../data/constants.js'

defineProps({ result: Object, reason: Object, isSpectator: Boolean, iWon: Boolean })
</script>
