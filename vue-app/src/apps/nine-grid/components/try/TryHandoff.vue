<!-- 換手：把手機交給下一位，按下去才會看到殘邊 -->
<template>
    <div class="grid min-h-0 flex-1 place-items-center overflow-y-auto p-4">
        <section class="flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl bg-raised p-6 text-center">
            <MiniBoard :layout="layout" :done="done" :current="current" class="w-28" />
            <div>
                <h1 class="m-0 font-display text-[32px] leading-tight font-normal">{{ resumed ? '接著畫' : '下一塊' }}：{{ layout.byId[current].name }}</h1>
                <p class="mt-2 mb-0 text-base leading-relaxed text-balance">{{ first ? '題目是一整張圖，這一位只畫正中央那一塊。' : '把手機交給下一位，先不要說前面畫了什麼。' }}</p>
            </div>
            <button type="button" class="ng-btn-primary w-full" @click="$emit('ready')">{{ first ? '看題目' : '換我了' }}</button>
        </section>
    </div>
</template>

<script setup>
import MiniBoard from '../MiniBoard.vue'

defineProps({
    layout: { type: Object, required: true },
    done: { type: Array, required: true },
    current: { type: String, required: true },
    first: { type: Boolean, default: false },
    resumed: { type: Boolean, default: false }, // 這一塊已經畫了一部分（重新整理後回來）
})
defineEmits(['ready'])
</script>
