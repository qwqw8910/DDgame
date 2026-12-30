<!-- 試畫用的調整：每一棒幾秒、殘邊多寬。改了就記住 -->
<template>
    <details class="group rounded-2xl bg-fill">
        <summary class="flex min-h-12 cursor-pointer items-center justify-between rounded-2xl px-4 text-base font-bold focus-visible:outline-3 focus-visible:outline-brand">{{ settings.layout === 'grid' ? '調整時間與殘邊' : '調整時間' }}<NgIcon name="down" class="transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" /></summary>
        <div class="flex flex-col gap-3 px-4 pb-4">
            <label class="flex min-h-11 cursor-pointer items-center gap-3 text-base font-bold">
                <input type="checkbox" :checked="!settings.timed" class="size-6 accent-(--color-brand)" @change="settings.timed = !$event.target.checked" />不限時間
            </label>
            <div v-for="s in stages" :key="s.key" class="flex items-center gap-2" :class="!settings.timed && 'opacity-40'">
                <span class="flex-1 text-base font-bold">{{ s.name }}</span>
                <button type="button" class="ng-btn-icon" :aria-label="`${s.name}少 5 秒`" :disabled="!settings.timed || settings[s.key] <= MIN" @click="settings[s.key] -= STEP">−</button>
                <span class="w-14 text-center text-base font-bold tabular-nums">{{ settings[s.key] }} 秒</span>
                <button type="button" class="ng-btn-icon" :aria-label="`${s.name}多 5 秒`" :disabled="!settings.timed || settings[s.key] >= MAX" @click="settings[s.key] += STEP">＋</button>
            </div>
            <label v-if="settings.layout === 'grid'" class="flex flex-col text-base font-bold">
                <span class="flex justify-between"><span>看得到的殘邊</span><span class="tabular-nums">{{ settings.strip }}%</span></span>
                <input v-model.number="settings.strip" type="range" min="10" max="30" step="5" class="h-11 w-full accent-(--color-brand)" />
            </label>
        </div>
    </details>
</template>

<script setup>
import { computed } from 'vue'
import NgIcon from '../NgIcon.vue'

const props = defineProps({ settings: { type: Object, required: true } }) // useTryGame 的 reactive 設定，直接改

const STEP = 5, MIN = 10, MAX = 120
const stages = computed(() => (props.settings.layout === 'grid'
    ? [{ key: 'center', name: '正中央' }, { key: 'cross', name: '上下左右' }, { key: 'corner', name: '四個角落' }]
    : [{ key: 'center', name: '正中央' }, { key: 'slice', name: '每一片' }]))
</script>
