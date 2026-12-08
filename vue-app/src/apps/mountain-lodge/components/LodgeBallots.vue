<template>
    <section class="game-card animate-slide-up shrink-0 py-3" aria-label="開票結果">
        <h3 class="m-0 mb-2 text-sm font-semibold text-label">🗳️ 投票明細</h3>
        <ul class="m-0 p-0 list-none flex flex-col gap-1 text-sm text-body">
            <li v-for="(id, i) in view.order" :key="id" class="animate-slide-up flex flex-wrap items-center gap-1.5"
                :style="{ animationDelay: `${i * 150}ms` }">
                <strong class="text-heading">{{ nameOf(id) }}</strong>
                <template v-if="ballots[id]">
                    → {{ locationOf(ballots[id]).name }}
                    <span v-if="voidedIds.includes(id)" class="badge text-ruby">⚖️ 已作廢</span>
                    <span v-else-if="merchantIds.includes(id)" class="badge">💰 ×2</span>
                </template>
                <span v-else>{{ view.lostVoteIds.includes(id) ? '🤵 無投票權' : '未投票' }}</span>
            </li>
        </ul>
        <ul v-if="view.reveals.length" class="m-0 mt-2 pl-5 text-sm text-label leading-relaxed">
            <li v-for="r in view.reveals" :key="r.playerId">{{ revealText(r) }}</li>
        </ul>
        <p v-else-if="phase === 'reveal'" class="m-0 mt-2 text-sm text-body">目前沒有人公開身份…</p>
    </section>
</template>

<script setup>
defineProps({
    view: Object, phase: String, ballots: Object, voidedIds: Array, merchantIds: Array,
    nameOf: Function, locationOf: Function, revealText: Function,
})
</script>
