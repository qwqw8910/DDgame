<!-- 玩法：九宮格或切片。房主可以選，其他人只看得到選了哪個 -->
<template>
    <div class="grid grid-cols-2 gap-2" role="group" aria-label="玩法">
        <component :is="isHost ? 'button' : 'div'" v-for="m in shown" :key="m.id" :type="isHost ? 'button' : undefined" :aria-pressed="isHost ? value === m.id : undefined"
            class="flex flex-col items-center gap-1 rounded-2xl border-3 bg-fill p-3 text-center text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
            :class="[value === m.id ? 'border-brand bg-brand-soft' : 'border-transparent', isHost ? 'cursor-pointer' : 'col-span-2']" @click="isHost && $emit('change', m.id)">
            <MiniBoard :layout="layoutOf(previewKey(m.id, playerCount))" current="C" class="w-16" />
            <span class="text-lg font-bold">{{ m.name }}</span>
            <span class="text-base leading-snug text-balance">{{ m.desc }}</span>
        </component>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import MiniBoard from '../MiniBoard.vue'
import { LAYOUTS } from '../../data/constants.js'
import { layoutOf, previewKey } from '../../data/layouts.js'

const props = defineProps({
    value: { type: String, required: true },
    playerCount: { type: Number, required: true },
    isHost: { type: Boolean, default: true },
})
defineEmits(['change'])
const shown = computed(() => LAYOUTS.filter(m => props.isHost || m.id === props.value))
</script>
