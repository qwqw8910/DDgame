<template>
    <!-- 投票：全員投完（或時間到）前都可以改票 -->
    <div class="animate-slide-up flex flex-col gap-2 border-t border-divider pt-4">
        <p v-if="view.lostVoteIds.includes(myId)" class="m-0 text-center text-body">你已公開管家身份，本局不能投票。</p>
        <template v-else>
            <p v-if="view.me.myVote" class="m-0 text-center text-success-text font-semibold">
                已投給「{{ locationOf(view.me.myVote).name }}」，等待其他人…
            </p>
            <p class="m-0 text-center text-label">
                {{ view.me.myVote
                    ? '全員投完前都可以改票：點選盤面上別的地點再按「改投」。'
                    : '點選盤面上的地點（也可以投自己的，或投客房）。全員投完前都可以改票。' }}
            </p>
            <button class="btn-primary btn-full" :disabled="!changed || pending" @click="confirmVote">
                <template v-if="pending"><span class="spinner spinner-sm" aria-hidden="true"></span> 送出中…</template>
                <template v-else-if="!voteChoice">{{ view.me.myVote ? '已投票（可改選其他地點）' : '請先選擇地點' }}</template>
                <template v-else-if="!changed">已投給這裡</template>
                <template v-else>{{ view.me.myVote ? '改投' : '投給' }}「{{ locationOf(voteChoice).name }}」</template>
            </button>
        </template>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import { useLodgeContext } from '../composables/useLodgeRoom.js'

const { view, myId, voteChoice, confirmVote, locationOf, pending } = useLodgeContext()
const changed = computed(() => !!voteChoice.value && voteChoice.value !== view.value.me.myVote)
</script>
