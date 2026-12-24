<template>
    <section>
        <AppAlert v-if="bill.missingRates.length" variant="info" action-label="前往設定匯率" @action="emit('fix-rates')">
            {{ bill.missingRates.join('、') }} 的支出還沒有匯率，所以沒有計入下面的金額。
        </AppAlert>

        <div class="game-card xlist__panel">
            <h2 class="xlist__heading">結算</h2>
            <p class="sb__sub">
                以 {{ bill.baseCurrency }} 結算，已簡化成最少的轉帳次數，每個人最後收到或付出的總金額不變，點「詳細」看每人最後的收支
            </p>
        </div>

        <div class="xlist__bar">
            <span class="sb__sub">共 {{ bill.simplified.length }} 筆</span>
            <div class="xlist__right">
                <div ref="viewEl" class="xlist__view">
                    <button type="button" class="xlist__viewbtn" aria-haspopup="menu" :aria-expanded="viewOpen"
                        @click="viewOpen = !viewOpen">
                        {{ layout === 'grid' ? '雙欄檢視' : '單欄檢視' }}
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"
                            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9" /></svg>
                    </button>
                    <div v-if="viewOpen" class="xcard__popover xlist__viewmenu" role="menu">
                        <label class="xlist__opt"><input v-model="layout" type="radio" value="list" /> 單欄</label>
                        <label class="xlist__opt"><input v-model="layout" type="radio" value="grid" /> 雙欄</label>
                    </div>
                </div>
            </div>
        </div>

        <p v-if="!bill.simplified.length" class="sb__empty">目前沒有人需要給錢 🎉</p>
        <div :class="['xlist__grid', { 'xlist__grid--2': layout === 'grid' }]">
            <TransferCard v-for="t in bill.simplified" :key="t.from + t.to" :transfer="t" :bill="bill"
                :name-of="nameOf" :rate-of="rateOf" :open="isOpen(t)" @toggle="toggleOpen(t)" />
        </div>
    </section>
</template>

<script setup>
// 分帳 — 「結算」頁籤：誰該給誰多少，可切換單欄／雙欄
import { ref, watch } from 'vue'
import AppAlert from '@/shared/components/AppAlert.vue'
import { useDismiss } from '@/shared/composables/useDismiss.js'
import TransferCard from './TransferCard.vue'

defineProps({
    bill: { type: Object, required: true },
    nameOf: { type: Function, required: true },
    rateOf: { type: Function, required: true },
})
const emit = defineEmits(['fix-rates'])

const LAYOUT_KEY = 'split-bill:expense-layout:v2'
const readLayout = () => { try { return localStorage.getItem(LAYOUT_KEY) === 'grid' ? 'grid' : 'list' } catch { return 'list' } }
const layout = ref(readLayout())      // list 單欄 | grid 雙欄（窄螢幕一律單欄）
watch(layout, (v) => { try { localStorage.setItem(LAYOUT_KEY, v) } catch { /* 無痕模式等情況不影響使用 */ } })

const viewOpen = ref(false)
const viewEl = ref(null)
useDismiss(viewOpen, viewEl)

const openKeys = ref(new Set())       // 展開「詳細」的卡片
const keyOf = (t) => `${t.from}>${t.to}`
const isOpen = (t) => openKeys.value.has(keyOf(t))
function toggleOpen(t) {
    const next = new Set(openKeys.value)
    if (!next.delete(keyOf(t))) next.add(keyOf(t))
    openKeys.value = next
}
</script>
