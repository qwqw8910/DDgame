<template>
    <article class="game-card xcard">
        <div class="xcard__head">
            <div class="min-w-0">
                <div class="xcard__title">
                    <span :class="{ 'xcard__me': transfer.from === bill.meMemberId }">{{ nameOf(transfer.from) }}</span>
                    <span class="xcard__arrow">給</span>
                    <span :class="{ 'xcard__me': transfer.to === bill.meMemberId }">{{ nameOf(transfer.to) }}</span>
                </div>
            </div>
            <div class="xcard__side"><span class="xcard__amount">{{ formatMoney(transfer.amount, bill.baseCurrency) }}</span></div>
        </div>

        <button type="button" class="xcard__toggle" :aria-expanded="open" @click="emit('toggle')">
            <span>詳細</span>
            <svg :class="['xcard__chev', { 'xcard__chev--up': open }]" viewBox="0 0 24 24" width="18" height="18" fill="none"
                stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="6 9 12 15 18 9" />
            </svg>
        </button>

        <div v-if="open" class="xcard__detail">
            <div class="sb__sub">{{ nameOf(transfer.from) }} 每筆支出的付款 − 應分攤：</div>
            <div v-for="r in bill.breakdown[transfer.from] ?? []" :key="r.expenseId" class="xcard__line xcard__line--split">
                <div class="min-w-0">
                    <div>{{ expenseTitle(r.expenseId) }}</div>
                    <div class="sb__sub">{{ detailNote(r.expenseId) }}</div>
                    <div class="sb__sub">
                        付款 {{ formatMoney(r.paid, bill.baseCurrency) }} − 分攤 {{ formatMoney(r.share, bill.baseCurrency) }}
                    </div>
                </div>
                <span :class="r.paid - r.share < 0 ? 'xcard__share' : 'xcard__minus'">
                    {{ r.paid - r.share < 0 ? '−' : '+' }} {{ formatMoney(Math.abs(r.paid - r.share), bill.baseCurrency) }}
                </span>
            </div>
            <div class="xcard__line xcard__line--split xcard__total">
                <span>{{ nameOf(transfer.from) }} 最後會付出</span>
                <span>{{ formatMoney(Math.abs(bill.balances[transfer.from] ?? 0), bill.baseCurrency) }}</span>
            </div>
            <div v-if="payTargets.length > 1" class="sb__sub">
                分別給：{{ payTargets.map(x => `${nameOf(x.to)} ${formatMoney(x.amount, bill.baseCurrency)}`).join('、') }}
            </div>
        </div>
    </article>
</template>

<script setup>
// 分帳 — 一筆轉帳（誰給誰）；展開後列出付款人每筆支出的「付款 − 應分攤」
import { computed } from 'vue'
import { formatMoney } from '../data/money.js'

const props = defineProps({
    transfer: { type: Object, required: true },   // { from, to, amount }
    bill: { type: Object, required: true },
    nameOf: { type: Function, required: true },
    rateOf: { type: Function, required: true },
    open: { type: Boolean, default: false },
})
const emit = defineEmits(['toggle'])

const payTargets = computed(() => props.bill.simplified.filter(t => t.from === props.transfer.from))
const expenseOf = (id) => props.bill.expenses.find(x => x.id === id)
const expenseTitle = (id) => expenseOf(id)?.title ?? '（已刪除的支出）'
const fmtDate = (iso) => new Date(iso).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })
function detailNote(expenseId) {
    const x = expenseOf(expenseId)
    if (!x) return ''
    const base = `${formatMoney(x.amount, x.currency)}・${fmtDate(x.paidAt)}`
    const rate = props.rateOf(x.currency)
    return x.currency === props.bill.baseCurrency || !rate ? base : `${base}・匯率 ${rate}`
}
</script>
