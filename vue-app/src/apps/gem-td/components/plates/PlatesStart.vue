<template>
    <PlatesDialog title="擺盤模式" hero>
        <template #top>
            <div class="relative">
                <img :src="HERO_IMAGE" alt="一群螞蟻朝草莓蛋糕前進" class="block h-[clamp(110px,24vh,210px)] w-full object-cover object-[72%_30%]" />
                <RouterLink :to="{ name: 'gem-td' }" class="gt-chip absolute top-3 left-3 font-bold no-underline">回大廳</RouterLink>
            </div>
        </template>
        <p class="mt-2 mb-3.5 text-base font-medium">擺盤子蓋迷宮，撐過 {{ WAVES }} 波，守住蛋糕。</p>
        <div class="grid grid-cols-3 gap-2" role="group" aria-label="桌子大小">
            <button v-for="(m, id) in MAPS" :key="id" type="button" :aria-pressed="save.map === id" :data-size="id"
                class="gtp-press grid content-end justify-items-center rounded-[14px] border-2 px-1 py-2 leading-tight text-(--gt-ink)"
                :class="save.map === id ? 'border-(--gt-ink) bg-(--gt-accent-soft) shadow-[0_0_0_2px_var(--gt-ink)]' : 'border-(--gt-line) bg-(--gt-surface)'" @click="emit('size', id)">
                <i class="gtp-size-map mb-1.5 rounded-[5px] border-2 border-(--gt-ink)" :style="{ aspectRatio: `${m.cols} / ${m.rows}`, height: `${m.rows * 3}px` }" />
                <b>{{ m.name }}</b><span class="text-[13px] font-medium">{{ m.note }}</span>
            </button>
        </div>
        <button type="button" data-main class="gtp-box gtp-press gtp-main mt-2.5 block min-h-[60px] w-full rounded-[14px] !bg-(--gt-accent) text-[21px] font-bold !text-white" @click="emit('play')">{{ save.runs ? '開始' : '馬上玩' }}</button>
        <button type="button" class="gtp-box gtp-press mt-2.5 block min-h-[54px] w-full rounded-[14px] text-lg font-bold" @click="emit('daily')">今日挑戰{{ todayBest ? `（最佳 ${todayBest.toLocaleString()}）` : '：大家同一副盤子' }}</button>
        <p v-if="save.bests[save.map]" class="mt-3 mb-0 text-base font-medium">{{ MAPS[save.map].name }}最高分 {{ save.bests[save.map].toLocaleString() }}</p>
    </PlatesDialog>
</template>

<script setup>
import { computed } from 'vue'
import { MAPS, WAVES } from '@gt-plates/index.mjs'
import { HERO_IMAGE } from '../../data/gems.js'
import PlatesDialog from './PlatesDialog.vue'

const props = defineProps({
    save: { type: Object, required: true },
    today: { type: String, required: true },
})
const emit = defineEmits(['size', 'play', 'daily'])
const todayBest = computed(() => props.save.daily[props.today] ?? 0)
</script>
