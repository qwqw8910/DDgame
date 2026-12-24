<template>
    <div class="xlist__search">
        <input v-model="text" class="game-input" :placeholder="placeholder" :aria-label="label" />
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><line x1="20" y1="20" x2="16.5" y2="16.5" /></svg>
    </div>
</template>

<script setup>
// 分帳 — 列表上方的搜尋框
defineProps({
    placeholder: { type: String, required: true },
    label: { type: String, required: true },
})
const text = defineModel({ type: String, default: '' })
</script>
