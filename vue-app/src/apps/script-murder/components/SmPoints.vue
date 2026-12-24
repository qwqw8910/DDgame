<template>
    <!-- 搜證點：實心＝還能用，空心＝用掉了 -->
    <span class="inline-flex items-center gap-1.5" role="img" :aria-label="`搜證點剩 ${points} 點，共 ${max} 點`">
        <span v-for="i in Math.max(max, points)" :key="i" aria-hidden="true"
            :class="['size-3 rounded-full border-2 border-brand transition-colors duration-300', i <= points ? 'bg-brand' : 'bg-transparent opacity-50']" />
    </span>
</template>

<script setup>
defineProps({
    points: { type: Number, default: 0 },
    max: { type: Number, default: 0 },
})
</script>
