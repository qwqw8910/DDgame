<template>
    <!-- 收起來的一塊：標題一行，點開才看內容 -->
    <section :class="[tile, '!p-0']" :aria-labelledby="titleId">
        <h3 class="m-0">
            <button type="button" :aria-expanded="open" :aria-controls="bodyId"
                class="flex min-h-12 w-full cursor-pointer items-center gap-2 rounded-tile border-0 bg-transparent px-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                @click="open = !open">
                <span :id="titleId" :class="[labelTitle, 'min-w-0 flex-1']">{{ title }}</span>
                <span v-if="note" class="shrink-0 font-text text-sm font-normal text-ink-muted">{{ note }}</span>
                <RoomIcon name="down" :class="['text-ink-muted transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-180']" />
            </button>
        </h3>
        <div v-show="open" :id="bodyId" class="px-4 pb-4"><slot /></div>
    </section>
</template>

<script setup>
import { ref, useId } from 'vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import { tile, labelTitle } from '../../data/ui.js'

defineProps({
    title: { type: String, required: true },
    note: { type: String, default: '' },
})
const titleId = useId(); const bodyId = useId()
const open = ref(false)
</script>
