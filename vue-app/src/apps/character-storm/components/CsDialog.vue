<template>
    <div class="overlay" @click.self="emit('dismiss')">
        <div class="overlay-card" :style="{ maxWidth }">
            <div class="section-header" style="margin-bottom:12px">
                <div class="section-icon">{{ icon }}</div>
                <h2 class="neon-heading" style="font-size:20px">{{ title }}</h2>
                <p class="section-subtitle">{{ message }}</p>
            </div>
            <div v-if="confirmText" style="display:flex;gap:10px;margin-top:8px">
                <button class="btn-secondary" style="flex:1" @click="emit('cancel')">{{ cancelText }}</button>
                <button class="btn-primary" style="flex:1" @click="emit('confirm')">{{ confirmText }}</button>
            </div>
        </div>
    </div>
</template>

<script setup>
// 默契字囊團 — 房間頁的小視窗（離開、重新一局、題庫用完）；沒給 confirmText 就只顯示訊息
defineProps({
    icon: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    cancelText: { type: String, default: '取消' },
    confirmText: { type: String, default: '' },
    maxWidth: { type: String, default: '340px' },
})
const emit = defineEmits(['dismiss', 'cancel', 'confirm'])
</script>
