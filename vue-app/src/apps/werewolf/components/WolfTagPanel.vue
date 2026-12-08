<template>
    <div class="shrink-0 rounded-tile bg-raised p-3 shadow-(--shadow-tile)">
        <div class="mb-2 flex items-center justify-between gap-2">
            <p class="m-0 min-w-0 truncate text-base font-semibold">🏷️ 標記 {{ seatLabel(seat.id) }}</p>
            <button type="button" :class="ghostBtnClass" @click="emit('close')">收起</button>
        </div>
        <div class="flex flex-wrap gap-2" role="group" aria-label="快速陣營標記">
            <button v-for="t in TAGS" :key="t.id" type="button" :aria-pressed="(tags[seat.id] ?? []).includes(t.id)"
                :title="t.label"
                class="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-full border-0 px-3 text-base transition-[background-color,scale] duration-150 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                :class="(tags[seat.id] ?? []).includes(t.id) ? 'bg-brand text-on-brand' : 'bg-fill text-ink hover:bg-hairline'"
                @click="emit('toggle', seat.id, t.id)">
                <span aria-hidden="true">{{ t.emoji }}</span>{{ t.label }}
            </button>
        </div>
        <p class="m-0 mt-2 text-base text-ink-faint">只有你看得到，每個座位最多 2 張；再點一次取消。</p>
    </div>
</template>

<script setup>
import { TAGS } from '../composables/useWwTags.js'
import { ghostBtnClass } from '../data/ui.js'

defineProps({
    seat: { type: Object, required: true },
    tags: { type: Object, required: true },
    seatLabel: { type: Function, required: true },
})
const emit = defineEmits(['close', 'toggle'])
</script>
