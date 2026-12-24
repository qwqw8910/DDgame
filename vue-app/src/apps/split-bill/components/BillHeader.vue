<template>
    <header class="sb-header">
        <div class="sb-header__inner">
            <button class="sb-header__back" aria-label="返回分帳入口" @click="emit('home')">
                <img :src="iconBack" width="20" height="20" alt="" />
                <span class="sb-header__back-text">返回分帳入口</span>
            </button>

            <div class="sb-header__title">
                <span class="sb-header__name">{{ name || '分帳' }}</span>
                <span class="sb-header__code">{{ roomId }}</span>
            </div>

            <div class="sb-header__actions">
                <button class="sb-header__icon" title="複製邀請連結" aria-label="複製邀請連結" @click="emit('copy-link')">
                    <img :src="iconLink" width="24" height="24" alt="" />
                </button>
            </div>
        </div>
    </header>
</template>

<script setup>
// 分帳 — 帳本頁頂列
import iconBack from '../assets/back.svg'
import iconLink from '../assets/link.svg'

defineProps({
    name: { type: String, default: '' },
    roomId: { type: String, default: '' },
})
const emit = defineEmits(['home', 'copy-link'])
</script>
