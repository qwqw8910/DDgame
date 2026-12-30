<!-- 已經畫好、這一輪沒輪到或在觀戰的人看到的：誰還在畫。每個人畫的是不同的圖，所以列名單 -->
<template>
    <div class="ng-review">
        <div class="grid min-h-0 flex-1 place-items-center overflow-y-auto p-4">
            <ul class="m-0 grid w-full max-w-md list-none gap-2 p-0" :class="people.length > 4 && 'grid-cols-2'">
                <li v-for="p in people" :key="p.id" class="flex min-h-13 items-center gap-3 rounded-2xl bg-raised px-4 text-lg font-bold">
                    <span class="min-w-0 flex-1 truncate">{{ view.names[p.id] }}</span>
                    <NgIcon v-if="p.done" name="check" class="text-brand" /><NgIcon v-else name="pen" class="text-ink-muted" />
                    <span class="sr-only">{{ p.done ? '畫好了' : '還在畫' }}</span>
                </li>
            </ul>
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

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
    note: { type: String, default: '' },
    secondsLeft: { type: Number, required: true },
})

const people = computed(() => Object.keys(props.view.tasks).map(id => ({ id, done: props.view.submitted.includes(id) })))
const title = computed(() => {
    if (props.view.tasks[props.myId]) return '你畫好了'
    return props.view.playerIds.includes(props.myId) ? '這一輪休息' : '觀戰中'
})
</script>
