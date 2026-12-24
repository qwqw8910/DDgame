<template>
    <SbModal title="新增幣別" @close="emit('close')">
        <label class="eform__label" style="margin-top:0">幣別</label>
        <SbSelect v-model="currency" aria-label="選擇要新增的幣別" placeholder="選擇幣別" :options="options" />

        <label class="eform__label">匯率（必填）</label>
        <div class="sb__rate" style="margin:0">
            <span class="sb__rate-label">1 {{ currency || '外幣' }} =</span>
            <input v-model="rate" class="game-input sb__rate-input" inputmode="decimal" placeholder="實際匯率"
                @keydown.enter="submit" />
            <span class="sb__rate-label">{{ baseCurrency }}</span>
        </div>
        <template #actions>
            <button class="btn-ghost" @click="emit('close')">取消</button>
            <button class="btn-primary" :disabled="!canSubmit" @click="submit">新增</button>
        </template>
    </SbModal>
</template>

<script setup>
// 分帳 — 新增幣別與匯率；initial 可直接帶入缺匯率的幣別
import { computed, ref } from 'vue'
import SbModal from './SbModal.vue'
import SbSelect from './SbSelect.vue'
import { CURRENCIES } from '../data/money.js'

const props = defineProps({
    baseCurrency: { type: String, required: true },
    existing: { type: Array, required: true },   // 已設定過匯率的幣別代碼
    initial: { type: String, default: '' },
})
const emit = defineEmits(['close', 'submit'])

const currency = ref(props.initial)
const rate = ref('')
const options = computed(() => CURRENCIES
    .filter(c => c.code !== props.baseCurrency && !props.existing.includes(c.code))
    .map(c => ({ value: c.code, label: c.label })))
const canSubmit = computed(() => !!currency.value && Number(rate.value) > 0)
function submit() {
    if (canSubmit.value) emit('submit', currency.value, Number(rate.value))
}
</script>
