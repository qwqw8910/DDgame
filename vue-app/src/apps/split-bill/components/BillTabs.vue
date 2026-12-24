<template>
    <nav ref="tabsEl" class="sb__tabs" role="tablist">
        <span class="sb__tab-ind" :style="tabInd" aria-hidden="true"></span>
        <button v-for="t in tabs" :key="t.id" role="tab" :aria-selected="tab === t.id"
            :class="['sb__tab', { 'sb__tab--on': tab === t.id }]" @click="tab = t.id">{{ t.label }}</button>
    </nav>
</template>

<script setup>
// 分帳 — 頁籤列，選中的色塊會滑過去
import { nextTick, onUnmounted, ref, watch } from 'vue'

defineProps({ tabs: { type: Array, required: true } })   // [{ id, label }]
const tab = defineModel({ type: String, required: true })

// 頁籤選中色塊：量測目前選中的頁籤位置，用 transform 滑過去
const tabsEl = ref(null)
const tabInd = ref({ opacity: 0 })
// 黏稠拉伸：前緣先到、後緣延遲跟上，移動途中色塊會被拉長再縮回
const FAST = '0.28s cubic-bezier(0.34, 1.2, 0.64, 1)'
const SLOW = '0.34s cubic-bezier(0.4, 0, 0.2, 1) 0.02s'
let _lastLeft = null
function updateTabInd(animate = true) {
    const nav = tabsEl.value
    const el = nav?.querySelector('[aria-selected="true"]')
    if (!el) return
    const left = el.offsetLeft
    const right = nav.clientWidth - (left + el.offsetWidth)
    const movingRight = _lastLeft === null || left >= _lastLeft
    const move = animate && _lastLeft !== null && left !== _lastLeft
    _lastLeft = left
    const tl = move ? (movingRight ? SLOW : FAST) : 'none'
    const tr = move ? (movingRight ? FAST : SLOW) : 'none'
    tabInd.value = {
        left: `${left}px`, right: `${right}px`, height: `${el.offsetHeight}px`, top: `${el.offsetTop}px`, opacity: 1,
        transition: `left ${tl}, right ${tr}, opacity 0.2s`,
    }
}
let _tabRO = null
watch([tabsEl, tab], async ([nav]) => {
    await nextTick()
    updateTabInd()
    if (nav && !_tabRO && typeof ResizeObserver !== 'undefined') {
        _tabRO = new ResizeObserver(() => updateTabInd(false))
        _tabRO.observe(nav)
    }
}, { flush: 'post' })
onUnmounted(() => _tabRO?.disconnect())
</script>
