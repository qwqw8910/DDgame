<template>
    <section class="game-card flex shrink-0 flex-col gap-4" aria-label="我的區域">
        <!-- 我的角色牌：按住偷看、放開蓋回（玩家常用語音加分享螢幕，不能一直開著） -->
        <div v-if="view.me.card" class="flex flex-col items-center gap-1.5">
            <LodgeCard :card="view.me.card" peekable />
            <span class="text-xs text-body">我的角色牌（按住偷看）</span>
        </div>

        <LodgePassPanel v-if="phase === 'passing'" />

        <!-- 討論：想提早投票的人過半就會進入投票（公開資訊，不洩漏身份） -->
        <div v-if="phase === 'discussion'" class="flex flex-col gap-1.5">
            <button type="button" :class="['btn-full', iAmReady ? 'btn-primary' : 'btn-secondary']" :aria-pressed="iAmReady"
                :disabled="pending" @click="readyToVote">
                {{ iAmReady ? '✓ 我想投票了（再按一次取消）' : '我想提早投票' }}
            </button>
            <p class="m-0 text-center text-xs text-body">{{ view.readyIds.length }} / {{ view.order.length }} 人想投票，過半即提早進入投票</p>
        </div>

        <LodgeAbilityPanel />
        <LodgeVotePanel v-if="phase === 'voting'" />
    </section>
</template>

<script setup>
import { computed } from 'vue'
import LodgeCard from './LodgeCard.vue'
import LodgePassPanel from './LodgePassPanel.vue'
import LodgeAbilityPanel from './LodgeAbilityPanel.vue'
import LodgeVotePanel from './LodgeVotePanel.vue'
import { useLodgeContext } from '../composables/useLodgeRoom.js'

// 只負責排版與顯示我的牌；各階段的操作在子面板內，資料與動作由 useLodgeRoom 的 context 提供
const { view, phase, myId, pending, readyToVote } = useLodgeContext()
const iAmReady = computed(() => view.value.readyIds.includes(myId.value))
</script>
