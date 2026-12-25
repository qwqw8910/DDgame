<template>
    <!-- 某個地點的卡片：電腦版放在地圖下方，手機放在底部滑出的面板 -->
    <p v-if="!open" class="m-0 text-base text-ink-muted">這裡{{ actShortTitle(view, location.fromAct) }}才開放搜證。</p>
    <p v-else-if="!cards.length" class="m-0 text-base text-ink-muted">{{ searching ? '這裡目前沒有可以調查的東西。' : '搜證開始後才能調查這裡。' }}</p>
    <div v-else :class="clueGrid">
        <SmClueCard v-for="c in cards" :key="c.id" :clue="c" :script-id="view.script.id" :my-id="myId" :names="view.names"
            :can-search="canSearch" :points="view.me?.points ?? 0"
            @search="id => emit('search', id)" @deep="id => emit('deep', id)" />
    </div>
</template>

<script setup>
import { computed } from 'vue'
import SmClueCard from './SmClueCard.vue'
import { clueGrid } from '../../data/ui.js'
import { isSearching } from '../../data/search.js'
import { actShortTitle } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    location: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const emit = defineEmits(['search', 'deep'])

const open = computed(() => (props.location.fromAct ?? 0) <= props.view.actIndex)
const searching = computed(() => isSearching(props.view))
const canSearch = computed(() => searching.value && !!props.view.me)
// 可翻的、被拿走的、看得到的（深入卡也算在母卡的地點）
const cards = computed(() => (props.view.clues ?? []).filter(c => c.location === props.location.id))
</script>
