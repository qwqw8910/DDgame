<template>
    <section>
        <div class="game-card xlist__panel">
            <h2 class="xlist__heading" style="margin-bottom:12px">歷史紀錄</h2>
            <div class="xlist__filters">
                <SbSelect v-model="memberFilter" class="xlist__select" aria-label="依成員篩選" :options="memberOptions" />
                <SearchField v-model="search" placeholder="搜尋紀錄…" label="搜尋紀錄" />
            </div>
        </div>

        <div class="xlist__bar">
            <span class="sb__sub">共 {{ visibleLogs.length }} 筆</span>
        </div>

        <p v-if="!bill.activities.length" class="sb__empty">還沒有歷史紀錄</p>
        <p v-else-if="!visibleLogs.length" class="sb__empty">找不到符合條件的紀錄</p>
        <div v-for="a in visibleLogs" :key="a.id" class="sb__row sb__log">
            <span>{{ describeActivity(a, nameOf) }}</span>
            <span class="sb__sub">{{ fmtTime(a.createdAt) }}</span>
        </div>
    </section>
</template>

<script setup>
// 分帳 — 「歷史紀錄」頁籤：新的在上面
import { computed, ref } from 'vue'
import SbSelect from './SbSelect.vue'
import SearchField from './SearchField.vue'
import { describeActivity } from '../data/activityText.js'
import { memberFilterOptions } from '../data/memberOptions.js'

const props = defineProps({
    bill: { type: Object, required: true },
    nameOf: { type: Function, required: true },
})

const search = ref('')
const memberFilter = ref('')          // '' = 所有成員；否則只看該成員執行的操作
const memberOptions = computed(() => memberFilterOptions(props.bill.members))
const visibleLogs = computed(() => {
    const q = search.value.trim().toLowerCase()
    return props.bill.activities.slice().reverse()
        .filter(a => (!memberFilter.value || a.actor === memberFilter.value)
            && (!q || describeActivity(a, props.nameOf).toLowerCase().includes(q)))
})
const fmtTime = (iso) => new Date(iso).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
</script>
