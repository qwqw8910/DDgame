<template>
    <!-- 投票 / 放逐結果的操作區內容（多個根節點） -->
    <template v-if="phase === 'vote'">
        <p class="m-0 text-lg font-semibold"><WwIcon id="vote" :size="22" /> {{ view.vote.round === 2 ? 'PK 投票' : '投票放逐' }}</p>
        <template v-if="canVote">
            <p class="m-0 text-base text-ink-muted">在左邊點座位，再按確認（可以改票，全員投完才開票）。</p>
            <p v-if="me.myVote" class="m-0 text-base">你目前投：<b>{{ me.myVote === 'abstain' ? '棄票' : seatLabel(me.myVote) }}</b></p>
            <button type="button" :class="primaryBtnClass" :disabled="!picked" @click="emit('vote', picked)">
                {{ picked ? `投給 ${seatLabel(picked)}` : '先選一個座位' }}
            </button>
            <button type="button" :class="ghostBtnClass" @click="emit('vote', 'abstain')">棄票</button>
        </template>
        <p v-else class="m-0 text-base text-ink-muted">
            {{ me?.alive ? 'PK 的人不能投票，等其他人投完。' : '你已出局，只能旁觀。' }}
        </p>
        <p class="m-0 text-base text-ink-muted">已投 {{ votedIds.length }} / {{ view.vote.voterIds.length }}</p>
    </template>
    <template v-else-if="phase === 'exile' && view.lastVote">
        <p class="m-0 text-lg font-semibold"><WwIcon id="ballot" :size="22" /> 票型</p>
        <ul class="m-0 flex list-none flex-col gap-0.5 p-0 text-base">
            <li v-for="(t, voter) in view.lastVote.votes" :key="voter">
                {{ seatLabel(voter) }} → <b>{{ t === 'abstain' ? '棄票' : seatLabel(t) }}</b>
            </li>
        </ul>
    </template>
</template>

<script setup>
import WwIcon from './WwIcon.vue'
import { ghostBtnClass, primaryBtnClass } from '../data/ui.js'

defineProps({
    view: { type: Object, required: true },
    phase: { type: String, required: true },
    me: { type: Object, default: null },
    canVote: Boolean,
    picked: { type: String, default: null },
    votedIds: { type: Array, required: true },
    seatLabel: { type: Function, required: true },
})
const emit = defineEmits(['vote'])
</script>
