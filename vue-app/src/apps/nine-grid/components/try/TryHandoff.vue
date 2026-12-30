<!-- 換手：換下一位，按下去才會看到線索 -->
<template>
    <div class="grid min-h-0 flex-1 place-items-center overflow-y-auto p-4">
        <section class="flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl bg-raised p-6 text-center">
            <MiniBoard :layout="layout" :done="done" :current="current" class="w-28" />
            <div>
                <h1 class="m-0 font-display text-[32px] leading-tight font-normal">{{ resumed ? '接著畫' : '下一塊' }}：{{ layout.byId[current].name }}</h1>
                <p class="mt-2 mb-0 text-base leading-relaxed text-balance">{{ current === 'C' ? '原圖拿掉了。只看四周的邊，把中間補起來。' : layout.grid ? '這一格是空白的，照著旁邊的原圖把它畫完。' : '只看得到原圖正中央的一小塊，接著往外畫完這一塊。' }}</p>
            </div>
            <button type="button" class="ng-btn-primary w-full" @click="$emit('ready')">換我了</button>
        </section>
    </div>
</template>

<script setup>
import MiniBoard from '../MiniBoard.vue'

defineProps({
    layout: { type: Object, required: true },
    done: { type: Array, required: true },
    current: { type: String, required: true },
    resumed: { type: Boolean, default: false }, // 這一塊已經畫了一部分（重新整理後回來）
})
defineEmits(['ready'])
</script>
