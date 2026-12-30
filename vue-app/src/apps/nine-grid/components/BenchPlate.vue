<!-- 深色工作台：名牌＋右側的動作 -->
<template>
    <div class="flex flex-none items-center justify-between gap-3 bg-(--ng-bench) px-3 py-2">
        <div class="ng-plate">
            <p class="m-0 truncate font-display text-xl leading-tight">{{ name }}</p>
            <p v-if="note" class="m-0 truncate text-base leading-tight" aria-live="polite">{{ note }}</p>
        </div>
        <slot />
    </div>
</template>

<script setup>
defineProps({ name: { type: String, required: true }, note: { type: String, default: '' } })
</script>
