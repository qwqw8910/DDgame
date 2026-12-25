<template>
    <!-- 標題列：蛋糕血量、波次進度、金幣、速度、暫停 -->
    <header class="flex items-center font-bold" :class="narrow ? 'gap-[5px]' : 'gap-2'">
        <div class="gtp-box flex h-11 items-center gap-1 rounded-xl pr-2 pl-1" :class="view.lives > 0 && view.lives <= 3 && 'gtp-low'"
            role="img" :aria-label="`蛋糕剩餘血量 ${view.lives}`">
            <img :src="CAKE_IMAGE" alt="" class="size-8 object-contain" />
            <div class="grid grid-cols-5" :class="narrow ? 'gap-0.5' : 'gap-[3px]'">
                <i v-for="n in LIVES" :key="n" class="h-[11px] rounded-[3px] transition-colors duration-200"
                    :class="[narrow ? 'w-[7px]' : 'w-[9px]', n <= view.lives ? 'bg-(--gt-accent)' : 'bg-(--gt-line-soft)']" />
            </div>
        </div>

        <div class="gtp-box flex h-11 min-w-0 flex-1 rounded-xl leading-none whitespace-nowrap"
            :class="side ? 'items-center gap-3 px-3.5 text-base' : ['flex-col justify-center gap-1', narrow ? 'pr-[9px] pl-1.5 text-[13px]' : 'pr-3.5 pl-2.5 text-sm']">
            <b>{{ view.wave > WAVES ? `無盡 ${view.wave}` : `第 ${view.wave} 波` }}</b>
            <div class="relative rounded-[5px] bg-(--gt-track)" :class="side ? 'h-2.5 flex-1' : 'h-[7px]'">
                <i class="absolute inset-y-0 left-0 rounded-[5px] bg-(--gt-accent) transition-[width] duration-400" :style="{ width: `${Math.min(100, view.wave / WAVES * 100)}%` }" />
                <!-- 每 5 波一隻女王蟻 -->
                <s v-for="n in BOSS_WAVES" :key="n" class="absolute -top-0.5 -ml-[7px] rounded-full border-3 border-(--gt-ink)" :style="{ left: `${n / WAVES * 100}%` }"
                    :class="[side ? 'size-3.5' : 'size-[11px]', view.wave > n ? 'bg-(--gt-gold)' : 'bg-(--gt-surface)']" />
            </div>
        </div>

        <div class="gtp-box flex h-11 items-center gap-1.5 rounded-xl pr-2.5 pl-2 tabular-nums" role="img" :aria-label="`金幣 ${view.coins}`">
            <i class="size-5 rounded-full border-2 border-(--gt-ink) bg-(--gt-gold)" /><b>{{ view.coins }}</b>
        </div>
        <button type="button" class="gtp-box gtp-press h-11 min-w-11 rounded-xl px-1.5 font-bold" :aria-label="`遊戲速度 ${view.speed} 倍`" @click="emit('speed')">{{ view.speed }}×</button>
        <button type="button" class="gtp-box gtp-press grid h-11 min-w-11 place-items-center rounded-xl" aria-label="暫停" @click="emit('pause')">
            <svg viewBox="0 0 24 24" class="size-5" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /></svg>
        </button>
    </header>
</template>

<script setup>
import { WAVES, LIVES } from '@gt-plates/index.mjs'
import { useMediaQuery } from '@/shared/composables/useMediaQuery.js'
import { CAKE_IMAGE } from '../../data/gems.js'

const BOSS_WAVES = [5, 10, 15, 20]
defineProps({
    view: { type: Object, required: true },
    side: { type: Boolean, default: false }, // 寬版：操作區在右邊
})
const emit = defineEmits(['speed', 'pause'])
const narrow = useMediaQuery('(max-width: 380px)')
</script>
