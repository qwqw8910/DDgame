<template>
    <!--
      同機多人得分板：回合結算（本回合名次＋目前得分）與賽末（冠軍、頒獎、再來一場）。
      疊在賽道上方，置中卡片；不攔截賽道以外的區域。
    -->
    <div class="absolute inset-0 grid place-items-center bg-canvas/70 p-4 backdrop-blur-[2px]" data-no-flip>
        <section class="max-h-[calc(100dvh-2rem)] w-[min(92vw,30rem)] animate-pop-in overflow-y-auto rounded-tile bg-raised p-5 text-ink shadow-(--shadow-tile)"
            :aria-label="matchOver ? '比賽結果' : '回合結果'" aria-live="polite">
            <p class="m-0 text-base font-medium text-brand-ink">{{ matchOver ? '比賽結束' : `第 ${round} 回合` }}</p>
            <h2 class="mt-1 mb-4 font-display text-[28px] leading-tight font-normal">
                <template v-if="draw">同時出局，平手重賽</template>
                <template v-else-if="matchOver">🏆 {{ players[winner]?.label }} 奪冠！</template>
                <template v-else>{{ players[winner]?.label }} 拿下這回合</template>
            </h2>

            <ol class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="i in order" :key="i" class="flex items-center gap-3 rounded-inset bg-fill px-3 py-2"
                    :class="i === winner && !draw ? 'shadow-[inset_0_0_0_2px_var(--color-ink)]' : ''">
                    <CharIcon :shape="players[i].shape" :color="players[i].color" class="size-7 shrink-0" />
                    <span class="min-w-0 flex-1 truncate text-lg font-semibold" :style="{ color: players[i].color }">{{ players[i].label }}</span>
                    <span class="text-sm text-ink-muted tabular-nums">{{ players[i].lastDistance }} m</span>
                    <!-- 分數點：目標幾分就幾顆 -->
                    <span class="flex gap-1" :aria-label="`${players[i].score} 分`">
                        <span v-for="k in target" :key="k" class="size-3 rounded-full"
                            :class="k <= players[i].score ? '' : 'bg-hairline'"
                            :style="k <= players[i].score ? { backgroundColor: players[i].color } : null" />
                    </span>
                </li>
            </ol>

            <p v-if="!matchOver" class="m-0 mt-4 text-center text-base text-ink-muted">先拿到 {{ target }} 分的人獲勝 · 下一回合即將開始…</p>

            <div v-if="matchOver" class="mt-4 flex flex-col gap-2">
                <PartyAwards :awards="awards" :name-of="nameOf" title="同機頒獎" :delay="1200" @card="$emit('award')" />
                <button type="button" class="gr-btn-primary" @click="$emit('rematch')">再來一場</button>
                <div class="grid grid-cols-2 gap-2">
                    <button type="button" class="gr-btn-ghost" @click="$emit('repick')">換角色</button>
                    <button type="button" class="gr-btn-ghost" @click="$emit('exit')">回入口</button>
                </div>
            </div>
        </section>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import CharIcon from './CharIcon.vue'
import PartyAwards from '@/shared/components/PartyAwards.vue'

const props = defineProps({
    players: { type: Array, required: true }, // [{ label, shape, color, score, lastDistance }]
    ranking: { type: Array, default: () => [] }, // 本回合名次（序號）
    winner: { type: Number, default: -1 },
    draw: { type: Boolean, default: false },
    round: { type: Number, default: 1 },
    target: { type: Number, default: 3 },
    matchOver: { type: Boolean, default: false },
    awards: { type: Array, default: () => [] },
})
defineEmits(['rematch', 'repick', 'exit', 'award'])

const order = computed(() => (props.ranking.length ? props.ranking : props.players.map((_, i) => i)))
const nameOf = id => props.players[+id]?.label ?? id

</script>
