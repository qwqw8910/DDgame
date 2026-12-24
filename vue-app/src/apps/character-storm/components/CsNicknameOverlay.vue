<template>
    <div class="overlay">
        <div class="overlay-card">
            <div class="section-header" style="margin-bottom:16px">
                <div class="section-icon">👤</div>
                <h2 class="neon-heading" style="font-size:20px">輸入你的暱稱</h2>
                <p class="section-subtitle">讓朋友知道你是誰！</p>
            </div>
            <div v-if="error" class="error-alert">{{ error }}</div>
            <div class="input-wrapper" style="margin-bottom:12px">
                <span class="input-icon">✏️</span>
                <input v-model="nickname" ref="inputRef" class="game-input" type="text"
                    placeholder="你的暱稱…" maxlength="12" aria-label="暱稱" autocomplete="off" autocorrect="off"
                    autocapitalize="off" spellcheck="false" @keydown.enter="submit" />
            </div>
            <button class="btn-primary" @click="submit">
                加入房間 🚀
            </button>
        </div>
    </div>
</template>

<script setup>
// 默契字囊團 — 直接開邀請連結、還沒有暱稱時的輸入遮罩
import { onMounted, ref } from 'vue'

const emit = defineEmits(['submit'])
const nickname = ref('')
const error = ref('')
const inputRef = ref(null)

function submit() {
    const name = nickname.value.trim()
    if (name) emit('submit', name)
    else error.value = '請輸入暱稱'
}

onMounted(() => inputRef.value?.focus())
</script>
