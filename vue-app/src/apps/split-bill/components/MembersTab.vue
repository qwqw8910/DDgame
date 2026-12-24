<template>
    <section>
        <div class="game-card xlist__panel">
            <div class="xlist__top">
                <h2 class="xlist__heading">成員列表</h2>
                <button v-if="isHost" class="btn-secondary sb__add xlist__add" @click="emit('add')">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"
                        stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                    新增成員
                </button>
            </div>
            <SearchField v-model="search" placeholder="搜尋成員…" label="搜尋成員" />
        </div>

        <div class="xlist__bar">
            <span class="sb__sub">共 {{ visibleMembers.length }} 位</span>
            <div class="xlist__right">
                <label class="xlist__del"><input v-model="showLeft" type="checkbox" /> 顯示已離開</label>
            </div>
        </div>

        <p v-if="!visibleMembers.length" class="sb__empty">找不到符合條件的成員</p>
        <div v-else class="xlist__members">
            <div class="mhead"><span>成員名稱</span><span>類型</span><span>操作</span></div>
            <MemberCard v-for="m in visibleMembers" :key="m.id" :member="m" :is-me="m.id === bill.meMemberId"
                :can-manage="isHost && m.id !== bill.meMemberId && !m.leftAt"
                :can-invite="m.isVirtual && !m.leftAt && m.id !== bill.meMemberId"
                @transfer="emit('transfer', m)" @kick="emit('kick', m)" @copy-link="emit('copy-link', m)" />
        </div>
    </section>
</template>

<script setup>
// 分帳 — 「成員」頁籤：成員列表；新增、移交、移除由頁面處理
import { computed, ref } from 'vue'
import MemberCard from './MemberCard.vue'
import SearchField from './SearchField.vue'

const props = defineProps({
    bill: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
})
const emit = defineEmits(['add', 'transfer', 'kick', 'copy-link'])

const search = ref('')
const showLeft = ref(false)
const visibleMembers = computed(() => {
    const q = search.value.trim().toLowerCase()
    return props.bill.members.filter(m => (showLeft.value || !m.leftAt) && (!q || m.name.toLowerCase().includes(q)))
})
</script>
