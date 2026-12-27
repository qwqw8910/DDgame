<template>
    <!-- 這一幕發給我的記憶（只有本人看得到）：放在劇情最上面，不必自己去線索裡找 -->
    <section v-if="cards.length" :class="[tile, '!p-0 shadow-[inset_0_0_0_2px_var(--color-brand)]']" :aria-labelledby="titleId">
        <h3 class="m-0">
            <button type="button" :aria-expanded="open" :aria-controls="bodyId"
                class="flex min-h-12 w-full cursor-pointer items-center gap-2 rounded-tile border-0 bg-transparent px-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                @click="open = !open">
                <span :id="titleId" class="min-w-0 flex-1 font-text text-base font-semibold tracking-wider text-brand-ink">你想起了一些事</span>
                <span class="shrink-0 font-text text-sm font-normal text-ink-muted">只有你看得到</span>
                <RoomIcon name="down" :class="['text-ink-muted transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-180']" />
            </button>
        </h3>
        <div v-show="open" :id="bodyId" class="flex flex-col gap-2 px-4 pb-4">
            <SmClueCard v-for="c in cards" :key="c.id" :clue="c" :script-id="view.script.id" :my-id="myId" :names="view.names ?? {}" />
        </div>
    </section>
</template>

<script setup>
import { computed, ref, useId, watch } from 'vue'
import SmClueCard from '../clues/SmClueCard.vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import { tile } from '../../data/ui.js'
import { isMyMemory } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const titleId = useId(); const bodyId = useId()

const cards = computed(() => (props.view.phase === 'act'
    ? (props.view.clues ?? []).filter(c => c.act === props.view.actIndex && isMyMemory(c, props.myId)) : []))

// 一進新的一幕先攤開；開始公布道具、輪流發言後收成一行，不擋住大家正在看的東西，之後隨時可以再點開
const atActStart = computed(() => props.view.brief?.idx === 0)
const open = ref(atActStart.value)
watch(atActStart, (v) => { open.value = v })
</script>
