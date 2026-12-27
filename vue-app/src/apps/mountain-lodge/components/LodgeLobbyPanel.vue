<template>
    <section class="game-card animate-slide-up flex flex-col gap-5 w-full lg:max-w-xl lg:mx-auto">
        <div class="section-header">
                        <h2 class="neon-heading text-[22px]">等待玩家加入</h2>
            <p class="text-sm text-body m-0">Level {{ view.level }} 需要 {{ needPlayers }} ～ {{ playerLimit }} 人</p>
        </div>

        <div class="flex items-center justify-center gap-3">
            <div class="font-mono text-[28px] font-bold tracking-[6px] text-neon-purple-light">{{ roomState.roomId }}</div>
            <button class="header-icon-btn text-lg" title="邀請朋友" aria-label="邀請朋友" @click="$emit('invite')">🔗</button>
        </div>

        <!-- 玩家列表 -->
        <ul class="flex flex-col gap-2 m-0 p-0 list-none">
            <li v-for="p in roomState.players" :key="p.id"
                class="flex items-center justify-between px-3.5 py-2.5 rounded-[10px] bg-subtle border border-border">
                <div class="flex items-center gap-2 min-w-0">
                    <span :class="['inline-block w-2.5 h-2.5 rounded-full shrink-0', p.is_online ? 'bg-success' : 'bg-ruby']"
                        :title="p.is_online ? '在線' : '離線'"></span>
                    <span class="font-medium text-heading truncate">{{ p.nickname }}</span>
                    <span v-if="p.id === roomState.room.host_player_id" class="badge badge-host">房主</span>
                    <span v-if="p.id === roomState.myPlayerId" class="badge badge-me">我</span>
                </div>
                <span class="text-sm text-body shrink-0" title="累計勝場">🏆 {{ p.score ?? 0 }}</span>
            </li>
        </ul>

        <!-- 房間設定（房主可改，其他人唯讀） -->
        <fieldset class="rounded-xl border border-border p-3.5 m-0 flex flex-col gap-3" :disabled="!roomState.isHost">
            <legend class="px-1.5 text-sm text-label">房間設定{{ roomState.isHost ? '' : '（由房主決定）' }}</legend>
            <label class="flex flex-col gap-1 text-sm text-label">
                難度
                <select class="game-input cursor-pointer" :value="view.level"
                    @change="$emit('settings', { level: Number($event.target.value) })">
                    <option v-for="l in levelOptions" :key="l.value" :value="l.value">{{ l.text }}</option>
                </select>
            </label>
            <label class="flex flex-col gap-1 text-sm text-label">
                討論時間
                <select class="game-input cursor-pointer" :value="view.discussionSeconds"
                    @change="$emit('settings', { discussionSeconds: Number($event.target.value) })">
                    <option v-for="s in DISCUSSION_CHOICES" :key="s" :value="s">{{ s / 60 }} 分鐘</option>
                </select>
            </label>
        </fieldset>

        <template v-if="roomState.isHost">
            <button class="btn-primary btn-full" :disabled="!!blockReason || pending" @click="$emit('start')">
                {{ pending ? '送出中…' : '開始遊戲' }}
            </button>
            <!-- 無法開始的原因放在按鈕正下方 -->
            <p v-if="blockReason" class="m-0 text-center text-sm text-ruby" role="alert">{{ blockReason }}</p>
        </template>
        <p v-else class="text-center text-body m-0">
            {{ blockReason || '等待房主開始遊戲…' }}
        </p>
        <SwitchGameButton class="btn-ghost btn-full" />

        <details class="text-sm text-body">
            <summary class="cursor-pointer text-label">玩法簡介</summary>
            <ol class="mt-2 pl-5 leading-relaxed">
                <li>每人拿到一個地點，角色牌蓋在自己的地點上；多出的一張會放進「客房」。</li>
                <li>傳牌：抽 2 張、留 1 張，另一張傳給任一尚無角色的人，並用語音說出「目擊情報」（可以說謊）。</li>
                <li>討論：{{ view.discussionSeconds / 60 }} 分鐘內互相指控、找矛盾（語音自行處理）。</li>
                <li>投票：每人投 1 個地點，客房也可以投。得票最高的地點，其角色牌送進鍋爐室；殺人魔被關進去 → 好人贏。</li>
                <li>能力：偵探、管家在討論時公開身份；律師、富商在開票後的 {{ REVEAL_SECONDS }} 秒內公開。炸彈客被關進鍋爐室則單獨獲勝。</li>
            </ol>
        </details>
    </section>
</template>

<script setup>
import { computed } from 'vue'
import SwitchGameButton from '@/shared/components/room/SwitchGameButton.vue'
import { LEVEL_CHOICES, LEVEL_PLAYERS, DISCUSSION_CHOICES, REVEAL_SECONDS } from '../data/constants.js'

const props = defineProps({
    view: Object, roomState: Object, needPlayers: Number, playerLimit: Number, pending: Boolean,
})
defineEmits(['invite', 'settings', 'start'])

const count = computed(() => props.roomState.players.length)

// 難度選單依目前人數標示是否可開局；不符合的排在後面但仍可選（房主可能還在等人）
const levelOptions = computed(() => LEVEL_CHOICES
    .map(l => {
        const [min, max] = LEVEL_PLAYERS[l.value]
        const ok = count.value >= min && count.value <= max
        return { ...l, ok, text: `${ok ? '✓ 可開局' : `需 ${min}–${max} 人`}｜${l.label}（${l.desc}）` }
    })
    .sort((a, b) => Number(b.ok) - Number(a.ok) || a.value - b.value))

const blockReason = computed(() => {
    if (count.value < props.needPlayers) return `Level ${props.view.level} 還需要 ${props.needPlayers - count.value} 人才能開始`
    if (count.value > props.playerLimit) return `Level ${props.view.level} 最多 ${props.playerLimit} 人，請改選其他難度`
    return ''
})
</script>
