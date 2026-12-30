<!-- 沒輪到、已經畫好或在觀戰的人看到的：誰在畫哪一塊、畫好了沒 -->
<template>
    <div class="ng-review">
        <div class="ng-wait min-h-0 flex-1 p-4">
            <!-- 第一棒每人畫不同的圖，所以列名單 -->
            <ul v-if="phase === 'center'" class="m-0 grid w-full max-w-md list-none gap-2 p-0" :class="people.length > 4 && 'grid-cols-2'">
                <li v-for="p in people" :key="p.id" class="flex min-h-13 items-center gap-3 rounded-2xl bg-raised px-4 text-lg font-bold">
                    <span class="min-w-0 flex-1 truncate">{{ names[p.id] }}</span>
                    <NgIcon v-if="p.done" name="check" class="text-brand" /><NgIcon v-else name="pen" class="text-ink-muted" />
                    <span class="sr-only">{{ p.done ? '畫好了' : '還在畫' }}</span>
                </li>
            </ul>
            <div v-else class="ng-wait-board relative bg-(--ng-bench)">
                <PieceShapes :layout="layout" :piece-class="id => ['stroke-(--ng-bench) stroke-[6]', now[id] ? 'fill-white' : view.authors[id] ? 'fill-(--ng-steel)' : 'fill-white/15']" class="absolute inset-0 size-full" />
                <PieceLabels v-slot="{ id }" :layout="layout">
                    <template v-if="now[id] || view.authors[id]">
                        <NgIcon v-if="now[id] && !now[id].done" name="pen" class="text-brand" /><NgIcon v-else name="check" :class="now[id] ? 'text-brand' : 'text-ink'" />
                        <span class="w-full truncate px-1 text-base leading-tight font-bold">{{ names[now[id]?.id ?? view.authors[id]] }}</span>
                        <span class="sr-only">{{ layout.byId[id].name }}{{ now[id] && !now[id].done ? '還在畫' : '畫好了' }}</span>
                    </template>
                    <span v-else class="sr-only">{{ layout.byId[id].name }}還沒輪到</span>
                </PieceLabels>
            </div>
        </div>
        <div class="ng-review-side">
            <BenchPlate :name="title" :note="note">
                <p class="m-0 flex-none pr-1 font-display text-[32px] leading-none text-white tabular-nums">{{ secondsLeft }}<span class="ml-1 text-base">秒</span></p>
            </BenchPlate>
        </div>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import BenchPlate from '../BenchPlate.vue'
import NgIcon from '../NgIcon.vue'
import PieceLabels from '../PieceLabels.vue'
import PieceShapes from '../PieceShapes.vue'

const props = defineProps({
    view: { type: Object, required: true },
    layout: { type: Object, required: true },
    myId: { type: String, default: '' },
    note: { type: String, default: '' },
    secondsLeft: { type: Number, required: true },
})

const phase = computed(() => props.view.phase)
const names = computed(() => props.view.names)
const people = computed(() => Object.keys(props.view.tasks).map(id => ({ id, done: props.view.submitted.includes(id) })))
const now = computed(() => Object.fromEntries(people.value.map(p => [props.view.tasks[p.id].cell, p]))) // 這一輪：哪一塊 → 誰

const title = computed(() => {
    if (props.view.tasks[props.myId]) return '你畫好了'
    return props.view.playerIds.includes(props.myId) ? '這一輪休息' : '觀戰中'
})
</script>

<style scoped>
.ng-wait { container-type: size; display: grid; place-items: center; }
.ng-wait-board { width: min(100cqw, 100cqh, 30rem); aspect-ratio: 1; }
</style>
