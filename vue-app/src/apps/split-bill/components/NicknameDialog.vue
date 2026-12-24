<template>
    <SbModal title="輸入你的名字" text="同一個名字 = 同一個人，換手機也能接回帳務" :closable="false">
        <input v-model="name" class="game-input mt-3" style="padding-left:16px" maxlength="20"
            placeholder="你的名字" @keydown.enter="submit" />
        <template #actions>
            <button class="btn-primary" @click="submit">進入帳本</button>
        </template>
    </SbModal>
</template>

<script setup>
// 分帳 — 從邀請連結進來、還沒有名字時先問名字
import { ref } from 'vue'
import SbModal from './SbModal.vue'

const emit = defineEmits(['submit'])
const name = ref('')
function submit() {
    const n = name.value.trim()
    if (n) emit('submit', n)
}
</script>
