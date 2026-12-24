<template>
    <div id="sb-currency-settings" class="sset__card">
        <div class="sset__head">
            <h2 class="sset__heading">外幣與匯率</h2>
            <button v-if="isHost" class="sset__add" @click="emit('add')">
                <img :src="iconPlus" width="20" height="20" alt="" />
                新增幣別
            </button>
        </div>
        <p v-if="!foreignCurrencies.length" class="sset__body">尚未新增外幣，{{ isHost ? '「新增幣別」後「新增支出」才能選擇其他幣別。' : '請管理員先新增。' }}</p>
        <p v-else class="sset__body">全帳本共用，改了全部一起變。</p>
        <div v-for="c in foreignCurrencies" :key="c.code" class="sb__rate">
            <span class="sb__rate-label">1 {{ c.code }} =</span>
            <input v-model="rateDrafts[c.code]" class="game-input sb__rate-input" inputmode="decimal"
                :placeholder="rateOf(c.code) ? '' : '尚未設定'" @keydown.enter="saveRate(c.code)" />
            <span class="sb__rate-label">{{ bill.baseCurrency }}</span>
            <button class="btn-secondary sb__rate-btn" :disabled="!rateChanged(c.code)" @click="saveRate(c.code)">儲存</button>
            <button class="btn-ghost-sm" title="重置為最新匯率" @click="emit('refresh', c.code)">🔄 最新</button>
            <span v-if="bill.rates[c.code]" class="badge">{{ bill.rates[c.code].source === 'manual' ? '手動' : '自動' }}</span>
        </div>
    </div>
</template>

<script setup>
// 分帳 — 設定頁的「外幣與匯率」卡片
import { reactive, watch } from 'vue'
import { CURRENCIES } from '../data/money.js'
import iconPlus from '../assets/plus.svg'

const props = defineProps({
    bill: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
    foreignCurrencies: { type: Array, required: true },
    rateOf: { type: Function, required: true },
})
const emit = defineEmits(['add', 'save', 'refresh'])

const rateDrafts = reactive({})
watch(() => [props.bill.rates, props.bill.baseCurrency], () => {
    for (const c of CURRENCIES) rateDrafts[c.code] = props.bill.rates[c.code] ? String(props.bill.rates[c.code].rate) : ''
}, { immediate: true, deep: true })
const rateChanged = (code) => {
    const v = Number(rateDrafts[code])
    return rateDrafts[code] !== '' && v > 0 && v !== props.rateOf(code)
}
function saveRate(code) {
    if (rateChanged(code)) emit('save', code, Number(rateDrafts[code]))
}
</script>
