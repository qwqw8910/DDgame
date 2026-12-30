<!-- 這一場的玩法與題目：房主選，其他人看結果 -->
<template>
    <LayoutPicker class="mb-4" :value="options.layout" :player-count="playerCount" :is-host="isHost" @change="layout => $emit('set-options', { layout })" />
    <p v-if="!isHost" class="m-0 text-base leading-relaxed">{{ options.mode === 'pick' ? `房主自己挑圖片，挑了 ${options.photoIds.length} 張` : '從大家的圖片隨機抽' }}，不夠的用文字題目。</p>
    <div v-else class="flex flex-col gap-3">
        <div class="ng-seg" role="group" aria-label="題目怎麼選">
            <button v-for="m in MODES" :key="m.id" type="button" :aria-pressed="options.mode === m.id" @click="$emit('set-options', { mode: m.id })">{{ m.name }}</button>
        </div>
        <p class="m-0 text-base leading-relaxed text-ink-muted">幾個人玩就修幾張圖。{{ options.mode === 'pick' ? '沒挑滿的隨機補，圖片不夠就用文字題目。' : '沒玩過的圖片先抽，不夠的用文字題目。' }}</p>
        <button v-if="options.mode === 'pick'" type="button" class="ng-btn" @click="open = true">挑圖片（已選 {{ options.photoIds.length }} 張）</button>
        <PhotoPicker v-model:open="open" :photos="photos" :selected="options.photoIds" :player-count="playerCount"
            @load="before => $emit('load-photos', before)" @select="photoIds => $emit('set-options', { photoIds })" />
    </div>
</template>

<script setup>
import { ref } from 'vue'
import LayoutPicker from './LayoutPicker.vue'
import PhotoPicker from './PhotoPicker.vue'

defineProps({
    options: { type: Object, required: true }, // { layout, mode, photoIds }
    photos: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
    playerCount: { type: Number, required: true },
})
defineEmits(['set-options', 'load-photos'])

const MODES = [{ id: 'random', name: '隨機抽' }, { id: 'pick', name: '自己挑' }]
const open = ref(false)
</script>
