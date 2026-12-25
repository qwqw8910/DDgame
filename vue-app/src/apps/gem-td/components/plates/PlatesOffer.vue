<template>
    <!-- 升級：三張食譜卡挑一張 -->
    <PlatesDialog title="挑一張食譜">
        <button v-for="(o, i) in offer" :key="o.id" type="button" :data-main="i === 0 ? '' : undefined" :data-card="o.id" :style="{ animationDelay: `${i * 70}ms` }"
            class="gtp-box gtp-press gtp-plate--in mt-2.5 grid w-full grid-cols-[62px_1fr] items-center gap-3 rounded-2xl px-3 py-2.5 text-left" :class="o.now && 'gtp-plate--own'" @click="emit('choose', o.id)">
            <img :src="plateImage(CARDS[o.id].img)" alt="" class="size-[62px] object-contain" />
            <div class="min-w-0">
                <b class="block text-lg">{{ CARDS[o.id].name }}<template v-if="o.nth > 1">　第 {{ o.nth }} 張</template></b>
                <span class="block text-[15px] font-medium text-(--gt-text)">{{ CARDS[o.id].text }}</span>
                <span v-if="o.evolves" class="mt-1 flex flex-wrap items-center gap-1 text-[13px] font-bold text-(--gt-accent-ink)">
                    <span v-if="!o.now" class="flex items-center gap-1 text-[13px]"><img :src="towerImage(o.evolves)" alt="" class="size-[22px] object-contain" />滿級</span>
                    <span class="flex items-center gap-1 text-[13px]"><img :src="towerImage(KINDS[o.evolves].evo)" alt="" class="size-[22px] object-contain" />{{ o.now ? '馬上變身成' : '可變身成' }}{{ KINDS[o.evolves].evoName }}{{ o.now ? '！' : '' }}</span>
                </span>
            </div>
        </button>
    </PlatesDialog>
</template>

<script setup>
import { CARDS, KINDS } from '@gt-plates/index.mjs'
import { plateImage } from '../../data/plates.js'
import { towerImage } from '../../data/gems.js'
import PlatesDialog from './PlatesDialog.vue'

defineProps({ offer: { type: Array, required: true } }) // [{ id, nth, evolves, now }]
const emit = defineEmits(['choose'])
</script>
