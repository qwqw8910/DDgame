<template>
    <PlatesDialog :title="result.win ? '蛋糕守住了！' : `撐到第 ${result.wave} 波`">
        <template #top><img :src="result.win ? RESULT_WIN_IMAGE : RESULT_LOSE_IMAGE" alt="" class="mx-auto mt-5 -mb-3 block h-[110px] object-contain" /></template>
        <div class="font-display text-[56px] leading-none text-(--gt-accent) tabular-nums" role="img" :aria-label="`分數 ${result.score}`">{{ shown.toLocaleString() }}</div>
        <p class="mt-1 mb-0 text-base font-medium">{{ result.record ? '新紀錄！' : `最高分 ${result.best.toLocaleString()}` }}</p>
        <p v-if="near" class="mt-3 mb-0 rounded-xl bg-(--gt-accent-soft) px-2.5 py-2 text-base font-bold text-(--gt-accent-ink)">{{ near }}</p>
        <div class="mt-3.5 mb-1 grid grid-cols-3 gap-2">
            <div v-for="[name, value] in facts" :key="name" class="min-w-0 rounded-xl bg-(--gt-surface) px-1 py-2 text-[13px]">{{ name }}<b class="block text-[22px] leading-tight text-(--gt-ink)" :class="String(value).length > 5 && '!text-base'">{{ value }}</b></div>
        </div>
        <div v-if="result.unlock" class="mt-3 flex items-center gap-2.5 rounded-[14px] border-2 border-dashed border-[#C58A00] bg-[#FFF6DC] px-3 py-2 text-left">
            <img :src="plateImage(CARDS[result.unlock].img)" alt="" class="size-[46px] object-contain" />
            <div class="font-bold">解鎖新食譜：{{ CARDS[result.unlock].name }}<div class="text-sm font-medium">{{ CARDS[result.unlock].text }}</div></div>
        </div>
        <button type="button" data-main class="gtp-box gtp-press gtp-main mt-2.5 block min-h-[60px] w-full rounded-[14px] !bg-(--gt-accent) text-[21px] font-bold !text-white" @click="emit('again')">再來一局</button>
        <button v-if="result.win" type="button" class="gtp-box gtp-press mt-2.5 block min-h-[54px] w-full rounded-[14px] text-lg font-bold" @click="emit('endless')">繼續打無盡</button>
        <button type="button" class="gtp-box gtp-press mt-2.5 block min-h-[54px] w-full rounded-[14px] text-lg font-bold" @click="emit('title')">回標題</button>
    </PlatesDialog>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { CARDS, MOBS, WAVES } from '@gt-plates/index.mjs'
import { plateImage } from '../../data/plates.js'
import { RESULT_WIN_IMAGE, RESULT_LOSE_IMAGE } from '../../data/gems.js'
import PlatesDialog from './PlatesDialog.vue'

const props = defineProps({ result: { type: Object, required: true } })
const emit = defineEmits(['again', 'endless', 'title'])
const facts = computed(() => [['最高連擊', props.result.combo], ['合成', props.result.merges], ['最強', props.result.mvp]])

// 「差一點」：讓玩家知道離目標多近，才會想再來一局
const near = computed(() => {
    const { win, endless, killer, wave } = props.result
    if (win || endless) return ''
    if (killer?.type === 'boss') return `差一點！${MOBS.boss.name}只剩 ${Math.max(1, Math.round(killer.left * 100))}% 血`
    const toBoss = wave < WAVES ? Math.ceil(wave / 5) * 5 - wave : 0
    return toBoss ? `再撐 ${toBoss} 波就見到下一隻女王蟻` : `離通關只差 ${Math.max(1, WAVES - wave)} 波`
})

// 分數往上跳
const shown = ref(0)
let raf = 0
onMounted(() => {
    const t0 = performance.now()
    const roll = (t) => {
        const k = Math.min(1, Math.max(0, (t - t0) / 900))
        shown.value = Math.round(props.result.score * (1 - (1 - k) ** 3))
        if (k < 1) raf = requestAnimationFrame(roll)
    }
    raf = requestAnimationFrame(roll)
})
onUnmounted(() => cancelAnimationFrame(raf))
</script>
