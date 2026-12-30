<!-- 別人寫的一句說明 -->
<template>
    <p class="m-0 rounded-2xl border-2 border-ink bg-white px-4 py-2 text-center text-lg leading-snug font-bold text-balance text-ink">
        <span class="block text-base font-normal text-ink-muted">{{ hint.name }}說</span>{{ hint.text }}
    </p>
</template>

<script setup>
defineProps({ hint: { type: Object, required: true } }) // { name, text }
</script>
