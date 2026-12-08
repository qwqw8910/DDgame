<template>
    <div class="game-card shrink-0 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 !px-3 !py-1.5" aria-live="polite">
        <Transition name="phase-fade" mode="out-in">
            <div :key="phase + (view.actorId ?? '')" class="flex min-w-0 flex-col">
                <span class="text-base sm:text-lg font-bold text-heading leading-tight">{{ phaseLabel }}</span>
                <span class="text-xs sm:text-sm text-body truncate">{{ phaseHint }}</span>
            </div>
        </Transition>
        <div v-if="phase === 'passing' && view.actorId && afkActorId" class="flex flex-col items-end" role="timer">
            <span class="text-xs text-ruby">{{ nameOf(afkActorId) }} 已離線</span>
            <span class="text-sm font-bold text-ruby tabular-nums">{{ afkRemaining }} 秒後自動代傳</span>
        </div>
        <div v-else-if="phase === 'passing' && view.actorId && remaining > 0" class="flex flex-col items-end" role="timer">
            <span class="text-xs text-label">{{ isMyTurn ? '你' : nameOf(view.actorId) }} 閱牌中</span>
            <span :class="['font-mono text-2xl sm:text-3xl font-bold tabular-nums', remaining <= 3 ? 'text-ruby animate-timer-pulse' : 'text-neon-cyan']">{{ formatSeconds(remaining) }}</span>
        </div>
        <div v-else-if="phase === 'discussion'" class="flex flex-col items-end">
            <span class="font-mono text-2xl sm:text-3xl font-bold tabular-nums"
                :class="remaining <= 30 ? 'text-ruby animate-timer-pulse' : 'text-neon-cyan'" role="timer">
                {{ formatSeconds(remaining) }}
            </span>
            <span v-if="view.readyIds.length" class="text-xs text-label">{{ view.readyIds.length }} 人想投票</span>
        </div>
        <div v-else-if="phase === 'voting'" class="flex flex-col items-end" role="timer">
            <span :class="['font-mono text-2xl sm:text-3xl font-bold tabular-nums', remaining <= 10 ? 'text-ruby animate-timer-pulse' : 'text-neon-cyan']">{{ formatSeconds(remaining) }}</span>
            <span class="text-xs text-label">已投 {{ view.votedIds.length }}/{{ view.order.length - view.lostVoteIds.length }}</span>
        </div>
        <div v-else-if="phase === 'reveal'" role="timer"
            :class="['font-mono font-bold tabular-nums', canActNow ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-3xl', remaining <= 5 ? 'text-ruby animate-timer-pulse' : 'text-neon-cyan']">
            {{ formatSeconds(remaining) }}
        </div>
        <div class="basis-full flex flex-nowrap items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs text-body [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="本局角色板塊">
            <span class="text-label">本局角色：</span>
            <span v-for="k in view.levelRoles" :key="k" class="badge" :title="ROLES[k].hint">
                {{ ROLES[k].emoji }} {{ ROLES[k].name }}
            </span>
        </div>
    </div>
</template>

<script setup>
import { ROLES, formatSeconds } from '../data/constants.js'
import { useLodgeContext } from '../composables/useLodgeRoom.js'

const { view, phase, phaseLabel, phaseHint, remaining, isMyTurn, canActNow, nameOf, afkActorId, afkRemaining } = useLodgeContext()
</script>
