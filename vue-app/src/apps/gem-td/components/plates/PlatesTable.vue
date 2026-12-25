<template>
    <!-- 桌面：canvas 加上疊在上面的下一波預告、分數、連擊、橫幅與提示 -->
    <div class="relative" :style="{ '--cell': `${geo.cell}px`, '--strip': `${geo.strip}px`, '--left': `${geo.left}px` }">
        <canvas ref="canvas" class="gtp-canvas" aria-label="桌面" @pointerdown="emit('board-down', $event)" />

        <!-- 直向時靠著蟻窩左邊排、往左長，不會壓到蟻窩 -->
        <div v-if="groups.length" class="gtp-next gtp-shadow absolute top-0 flex h-(--strip) items-center font-bold" role="img" :aria-label="nextLabel"
            :class="[geo.tall ? 'right-[calc(50%+var(--cell)*.55)]' : 'left-(--left) gap-0.5', geo.tall && !tight && 'gap-0.5', textSize]">
            <b v-if="view.toWave > 1" class="rounded-[10px] bg-(--gt-ink) py-0.5 whitespace-nowrap" :class="geo.tall && tight ? 'mr-[3px] px-1.5' : 'mr-1.5 px-2'">{{ tight ? '再' : '再擺' }} {{ view.toWave }} 盤</b>
            <template v-else-if="!tight">下一波</template>
            <template v-for="[type, n] in groups" :key="type">
                <img :src="monsterImage(type)" alt="" class="object-contain" :class="iconSize" />{{ n }}
            </template>
        </div>
        <div class="gtp-shadow absolute top-0 right-0.5 flex h-(--strip) items-center font-display leading-none tabular-nums" :class="big ? 'text-[34px]' : 'text-[26px]'"
            role="img" :aria-label="`分數 ${view.score}`">{{ view.score.toLocaleString() }}</div>

        <div class="gtp-stroke pointer-events-none absolute top-[9.5%] right-2 text-right font-display !text-(--gt-accent) transition-opacity duration-300 [-webkit-text-stroke-width:5px]"
            :class="view.combo >= 5 ? 'opacity-100' : 'opacity-0'" aria-hidden="true">
            <b :key="comboShown" class="gtp-bump block leading-none font-normal" :style="{ fontSize: `${Math.min(40, geo.cell * 0.95)}px` }">{{ comboShown }}</b>
            <div :class="geo.cell < 38 ? 'text-sm' : 'text-lg'">{{ comboWord }}</div>
        </div>
        <div v-if="banner" :key="banner.key" class="gtp-banner gtp-stroke pointer-events-none absolute inset-x-0 top-[34%] text-center font-display leading-tight" role="status" :style="{ fontSize: `${Math.min(38, geo.cell)}px` }">{{ banner.text }}</div>
        <div class="pointer-events-none absolute bottom-1.5 left-1/2 w-max max-w-[94%] -translate-x-1/2 rounded-[14px] bg-(--gt-ink) px-4 py-2 text-center text-base font-bold text-white transition-opacity duration-200"
            :class="tip.on ? 'opacity-100' : 'opacity-0'" role="status">{{ tip.text }}</div>
    </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { MAPS, MOBS, WAVES, waveOf } from '@gt-plates/index.mjs'
import { monsterImage } from '../../data/gems.js'

const props = defineProps({
    view: { type: Object, required: true },
    geo: { type: Object, required: true }, // 一格幾 px、上方與左方留白、是否直向
    tip: { type: Object, required: true },
    banner: { type: Object, default: null },
    big: { type: Boolean, default: false },
})
const emit = defineEmits(['board-down'])
const canvas = ref(null)
defineExpose({ canvas })

// 下一波預告：只給圖和數量，看一眼就懂。種類多時縮小，手機才放得下
const groups = computed(() => (props.view.wave < WAVES || props.view.endless ? waveOf(props.view.wave + 1, MAPS[props.view.map]) : []))
const nextLabel = computed(() => `${props.view.toWave > 1 ? `再擺 ${props.view.toWave} 盤開打。` : ''}下一波：${groups.value.map(([t, n]) => `${MOBS[t].name} ${n} 隻`).join('、')}`)
const tight = computed(() => groups.value.length > 2)
const textSize = computed(() => (!props.geo.tall ? (props.big ? 'text-base' : 'text-sm') : groups.value.length > 3 ? 'text-xs tracking-[-.04em]' : 'text-[13px]'))
const iconSize = computed(() => (!props.geo.tall ? (props.big ? 'size-9' : 'size-7') : groups.value.length > 3 ? 'size-[15px]' : tight.value ? 'size-[18px]' : 'size-[22px]'))

// 連擊斷掉時數字留著淡出，不要先跳成 0
const comboShown = ref(0)
watch(() => props.view.combo, (n) => { if (n >= 5) comboShown.value = n })
const comboWord = computed(() => { const n = comboShown.value; return n >= 40 ? '甜到融化' : n >= 25 ? '糖分爆表' : n >= 10 ? '停不下來' : '連擊' })
</script>
