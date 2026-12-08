<template>
    <!-- 傳牌階段：輪到我 → 選牌、傳牌；其他人 → 等待進度與公開的傳牌路線 -->
    <div v-if="isMyTurn" class="animate-slide-up flex flex-col gap-3 border-t border-divider pt-4">
        <p class="m-0 font-semibold text-heading">
            {{ myHand.length ? `輪到你了！先看清這兩張牌（${PASS_LOCK_SECONDS} 秒閱牌後才能傳牌），選一張留下` : '' }}
        </p>
        <div class="flex flex-wrap justify-center gap-4">
            <div v-for="h in myHand" :key="h.id" class="flex flex-col items-center gap-2">
                <!-- 別人傳來的牌直接開著（他傳牌時會口頭講傳了什麼，開牌才能比對有沒有說謊）；自己剛抽到的牌蓋著，點一下翻面 -->
                <LodgeCard :card="h" :revealed="h.from === 'passed'" :peekable="h.from !== 'passed'" :toggle="h.from !== 'passed'" />
                <span class="text-xs text-body">{{ h.from === 'passed' ? `來自 ${nameOf(h.fromPlayerId)}` : '剛抽到' }}</span>
                <button type="button" :class="keepChoice === h.id ? 'btn-primary' : 'btn-secondary'"
                    :aria-pressed="keepChoice === h.id" @click="keepChoice = h.id">
                    {{ keepChoice === h.id ? '✓ 留下這張' : '留下這張' }}
                </button>
            </div>
        </div>
        <p v-if="isLastPlayer" class="m-0 text-sm text-body text-center">
            你是最後一位：另一張牌會被放進客房。
        </p>
        <p v-else class="m-0 text-sm text-body text-center">
            {{ keepChoice ? '接著點盤面上「還沒有角色」的地點，把另一張牌傳過去（可以口頭說謊）' : '先選要留下的牌' }}
        </p>
        <button class="btn-primary btn-full" :disabled="!canConfirmPass || passLocked || pending" @click="confirmPass">
            <template v-if="pending"><span class="spinner spinner-sm" aria-hidden="true"></span> 送出中…</template>
            <template v-else>{{ passLocked ? `🔒 閱牌中… ${Math.ceil(remaining)} 秒後才能傳牌` : isLastPlayer ? '留下這張，另一張放進客房' : '確認傳牌' }}</template>
        </button>
    </div>

    <!-- 等待：誰在操作、進度、傳牌路線（傳牌對象是公開資訊，牌的內容不是） -->
    <div v-else class="flex flex-col gap-2 border-t border-divider pt-4" aria-live="polite">
        <p class="m-0 text-center text-body">
            {{ view.me.card ? '你已經留下一張牌，' : '' }}等待 {{ nameOf(view.actorId) }}（{{ locationOf(view.actorId).name }}）傳牌…
        </p>
        <div class="flex items-center gap-2 text-xs text-label">
            <span class="shrink-0">傳牌進度 {{ passProgress.done }} / {{ passProgress.total }}</span>
            <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle" role="progressbar" :aria-valuenow="passProgress.done" aria-valuemin="0" :aria-valuemax="passProgress.total">
                <div class="h-full rounded-full bg-neon-purple-light transition-[width] duration-300"
                    :style="{ width: `${passProgress.total ? (passProgress.done / passProgress.total) * 100 : 0}%` }"></div>
            </div>
        </div>
        <LodgePassRoute />
    </div>
</template>

<script setup>
import LodgeCard from './LodgeCard.vue'
import LodgePassRoute from './LodgePassRoute.vue'
import { PASS_LOCK_SECONDS } from '../data/constants.js'
import { useLodgeContext } from '../composables/useLodgeRoom.js'

const {
    view, isMyTurn, myHand, isLastPlayer, canConfirmPass, passLocked, remaining, pending,
    keepChoice, confirmPass, nameOf, locationOf, passProgress,
} = useLodgeContext()
</script>
