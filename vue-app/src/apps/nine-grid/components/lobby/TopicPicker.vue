<!-- 這一場的玩法、速度與圖片：房主選，其他人看結果 -->
<template>
    <LayoutPicker class="mb-4" :value="options.layout" :player-count="playerCount" :is-host="isHost" @change="layout => $emit('set-options', { layout })" />
    <div v-if="isHost" class="ng-seg mb-2" role="group" aria-label="作畫速度">
        <button v-for="s in SPEEDS" :key="s.id" type="button" :aria-pressed="options.speed === s.id" @click="$emit('set-options', { speed: s.id })">{{ s.name }}</button>
    </div>
    <p class="mt-0 mb-4 text-base leading-relaxed"><strong v-if="!isHost">速度：{{ SPEEDS.find(s => s.id === options.speed).name }}。</strong>外圍每塊 {{ plan.outer }} 秒、中間 {{ plan.center }} 秒，作畫最多約 {{ plan.minutes }} 分鐘。</p>
    <p v-if="!isHost" class="m-0 text-base leading-relaxed">{{ options.mode === 'pick' ? `房主自己挑圖片，挑了 ${options.photoIds.length} 張` : '從大家的圖片隨機抽' }}，不夠的用內建名畫。</p>
    <div v-else class="flex flex-col gap-3">
        <div class="ng-seg" role="group" aria-label="圖片怎麼選">
            <button v-for="m in MODES" :key="m.id" type="button" :aria-pressed="options.mode === m.id" @click="$emit('set-options', { mode: m.id })">{{ m.name }}</button>
        </div>
        <p class="m-0 text-base leading-relaxed text-ink-muted">幾個人玩就修幾張圖。{{ options.mode === 'pick' ? '沒挑滿的隨機補，圖片不夠就用內建名畫。' : '沒玩過的圖片先抽，不夠的用內建名畫。' }}</p>
        <button v-if="options.mode === 'pick'" type="button" class="ng-btn" @click="open = true">挑圖片（已選 {{ options.photoIds.length }} 張）</button>
        <PhotoPicker v-model:open="open" :photos="photos" :selected="options.photoIds" :player-count="playerCount"
            @load="(scope, before) => $emit('load-photos', scope, before)" @select="photoIds => $emit('set-options', { photoIds })" />
    </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import LayoutPicker from './LayoutPicker.vue'
import PhotoPicker from './PhotoPicker.vue'
import { SPEEDS, drawPlan } from '../../data/constants.js'

const props = defineProps({
    options: { type: Object, required: true }, // { layout, speed, mode, photoIds }
    photos: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
    playerCount: { type: Number, required: true },
})
defineEmits(['set-options', 'load-photos'])

const MODES = [{ id: 'random', name: '隨機抽' }, { id: 'pick', name: '自己挑' }]
const open = ref(false)
const plan = computed(() => drawPlan(props.options, props.playerCount))
</script>
