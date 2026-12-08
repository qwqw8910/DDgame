<template>
    <Transition name="toast">
        <div v-if="toast.show" :class="['toast', 'show', toast.type]" role="status">{{ toast.msg }}</div>
    </Transition>
</template>

<script setup>
// 搭配 useToast 使用
defineProps({
    toast: { type: Object, required: true },
})
</script>
