<template>
    <SbModal title="新增成員" @close="emit('close')">
        <label class="eform__label" style="margin-top:0">成員名稱</label>
        <input ref="inputRef" v-model="name" class="game-input" style="padding-left:16px" maxlength="20"
            placeholder="例如：奶奶" @keydown.enter="submit" />
        <p class="sb__sub" style="margin-top:8px">之後有人用「同樣的名字」進來，就會自動接手這個成員的所有帳目，不會重複。</p>
        <template #actions>
            <button class="btn-ghost" @click="emit('close')">取消</button>
            <button class="btn-primary" :disabled="!name.trim()" @click="submit">新增</button>
        </template>
    </SbModal>
</template>

<script setup>
// 分帳 — 新增成員（虛擬成員，之後同名的人進來會自動接手）
import { onMounted, ref } from 'vue'
import SbModal from './SbModal.vue'

const emit = defineEmits(['close', 'submit'])
const name = ref('')
const inputRef = ref(null)

function submit() {
    const n = name.value.trim()
    if (n) emit('submit', n)
}
onMounted(() => inputRef.value?.focus())
</script>
