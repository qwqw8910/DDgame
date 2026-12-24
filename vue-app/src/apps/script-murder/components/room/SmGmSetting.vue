<template>
    <!-- 大廳：房主要不要當主持人。房主看到開關；其他人只在有主持人時看到說明 -->
    <section v-if="isHost || gmId" :class="tile + ' flex items-center gap-4 p-5'" :aria-labelledby="titleId">
        <div class="min-w-0 flex-1">
            <h3 :id="titleId" class="m-0 font-text text-base font-semibold text-ink">
                {{ isHost ? '我當主持人' : `主持人：${gmName}` }}
            </h3>
            <p :id="noteId" class="m-0 mt-1 text-base leading-relaxed text-ink-muted">
                <template v-if="isHost">不佔座位、沒有角色，也不投票。你會看到所有手冊、線索和真相，負責帶流程。</template>
                <template v-else>不參加遊戲，負責帶流程，看得到所有手冊、線索和真相。</template>
            </p>
        </div>
        <SwitchRoot v-if="isHost" :model-value="!!gmId" :aria-labelledby="titleId" :aria-describedby="noteId"
            class="relative h-8 w-14 shrink-0 cursor-pointer rounded-full border-0 bg-hairline p-0 transition-colors duration-150 after:absolute after:-inset-2 data-[state=checked]:bg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
            @update:model-value="on => emit('change', on)">
            <SwitchThumb class="block size-6 translate-x-1 rounded-full bg-white shadow transition-transform duration-150 data-[state=checked]:translate-x-7 motion-reduce:transition-none" />
        </SwitchRoot>
    </section>
</template>

<script setup>
import { useId } from 'vue'
import { SwitchRoot, SwitchThumb } from 'reka-ui'
import { tile } from '../../data/ui.js'

defineProps({
    isHost: { type: Boolean, default: false },
    gmId: { type: String, default: null },  // 目前的主持人；null＝沒有
    gmName: { type: String, default: '' },
})
const emit = defineEmits(['change'])
const titleId = useId(); const noteId = useId()
</script>
