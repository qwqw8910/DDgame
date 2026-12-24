<template>
    <section>
        <AppAlert v-if="bill.missingRates.length" variant="info" action-label="前往設定匯率" @action="emit('fix-rates')">
            {{ bill.missingRates.join('、') }} 的支出還沒有匯率，所以沒有計入結算金額。
        </AppAlert>

        <div class="game-card xlist__panel">
            <div class="xlist__top">
                <h2 class="xlist__heading">支出列表</h2>
                <button class="btn-secondary sb__add xlist__add" @click="emit('edit', null)">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"
                        stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                    新增支出
                </button>
            </div>
            <div class="xlist__filters">
                <SbSelect v-model="memberFilter" class="xlist__select" aria-label="依成員篩選" :options="memberOptions" />
                <SearchField v-model="search" placeholder="搜尋支出項目…" label="搜尋支出項目" />
            </div>
        </div>

        <div class="xlist__bar">
            <span class="sb__sub">共 {{ visibleExpenses.length }} 項</span>
            <div class="xlist__right">
            <label class="xlist__del"><input v-model="showDeleted" type="checkbox" /> 顯示已刪除</label>
            </div>
        </div>

        <p v-if="!bill.expenses.length" class="sb__empty">還沒有支出，按「新增支出」記下第一筆吧！</p>
        <p v-else-if="!visibleExpenses.length" class="sb__empty">找不到符合條件的支出</p>
        <div class="xlist__grid">
            <ExpenseCard v-for="x in visibleExpenses" :key="x.id" :expense="x" :name-of="nameOf"
                :me-member-id="bill.meMemberId" :base-currency="bill.baseCurrency" :rate="rateOf(x.currency)"
                :can-edit="!!bill.meMemberId" @edit="emit('edit', x)" @delete="emit('delete', x)"
                @restore="emit('restore', x.id)" />
        </div>
    </section>
</template>

<script setup>
// 分帳 — 「支出」頁籤：新增、篩選、支出卡片
import { computed, ref } from 'vue'
import AppAlert from '@/shared/components/AppAlert.vue'
import ExpenseCard from './ExpenseCard.vue'
import SbSelect from './SbSelect.vue'
import SearchField from './SearchField.vue'
import { memberFilterOptions } from '../data/memberOptions.js'

const props = defineProps({
    bill: { type: Object, required: true },
    nameOf: { type: Function, required: true },
    rateOf: { type: Function, required: true },
})
const emit = defineEmits(['edit', 'delete', 'restore', 'fix-rates'])

const search = ref('')
const memberFilter = ref('')          // '' = 所有成員；否則只看該成員「付款或參與分攤」的支出
const memberOptions = computed(() => memberFilterOptions(props.bill.members))
const showDeleted = ref(false)

const involves = (x, memberId) =>
    x.payers.some(p => p.memberId === memberId) || x.splits.some(s => s.memberId === memberId)
const visibleExpenses = computed(() => {
    const q = search.value.trim().toLowerCase()
    return props.bill.expenses
        .filter(x => (showDeleted.value || !x.deletedAt)
            && (!memberFilter.value || involves(x, memberFilter.value))
            && (!q || x.title.toLowerCase().includes(q) || x.note.toLowerCase().includes(q)))
        .slice()
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.createdAt.localeCompare(a.createdAt))
})
</script>
