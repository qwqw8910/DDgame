<!-- 揭曉的操作：成品／回放／對比 -->
<template>
    <div class="flex flex-col gap-3 bg-raised p-3 side:p-4">
        <div class="ng-seg" role="group" aria-label="檢視方式">
            <button v-for="m in modes" :key="m.id" type="button" :aria-pressed="mode === m.id" @click="$emit('update:mode', m.id)">{{ m.name }}</button>
        </div>
        <label v-if="mode === 'compare' && photo" class="flex items-center gap-3 text-base font-bold">
            <span class="flex-none">原圖</span>
            <input type="range" min="0" max="100" :value="blend" class="h-11 w-full accent-(--color-brand)" @input="$emit('update:blend', +$event.target.value)" />
        </label>
        <p class="m-0 text-base text-ink-muted">{{ stats }}</p>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import { sizeOf } from '../../engine/ops.js'

const props = defineProps({
    cells: { type: Object, required: true },
    photo: { type: Boolean, default: false },
    mode: { type: String, required: true },
    blend: { type: Number, required: true },
})
defineEmits(['update:mode', 'update:blend'])

const modes = computed(() => [{ id: 'done', name: '成品' }, { id: 'replay', name: '回放' }, { id: 'compare', name: props.photo ? '對比原圖' : '看題目' }])

// 試畫用：看筆跡資料量是否符合規格的估算
const stats = computed(() => {
    const sizes = Object.values(props.cells).map(c => sizeOf(c.ops) / 1024)
    return `筆跡共 ${sizes.reduce((a, b) => a + b, 0).toFixed(1)} KB，最大一格 ${Math.max(...sizes).toFixed(1)} KB`
})
</script>
