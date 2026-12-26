<template>
    <div class="sb-theme page-wrapper page-wrapper--scrollable">
        <BillHeader :name="bill.roomName" :room-id="roomState.roomId" @home="goHome" @invite="actions.invite" />

        <!-- 載入中 -->
        <div v-if="bill.loading && !roomState.room" class="fullscreen-overlay fullscreen-overlay--blur">
            <span class="spinner mb-3.5"></span>
            <p class="text-body text-base">{{ bill.loadingText || '連線中…' }}</p>
        </div>

        <NicknameDialog v-else-if="needNickname" @submit="enter" />

        <!-- 進房失敗 -->
        <main v-else-if="!roomState.room" class="main-content main-content--room">
            <div class="game-card text-center">
                <p class="text-xl mb-4 text-heading">{{ bill.error || '尚未進入帳本' }}</p>
                <button class="btn-secondary" @click="goHome">回到入口</button>
            </div>
        </main>

        <main v-else class="main-content main-content--room sb">
            <BillTabs v-model="tab" :tabs="TABS" />

            <!-- KeepAlive：切換頁籤時保留各頁籤的搜尋、篩選與展開狀態 -->
            <KeepAlive>
                <ExpensesTab v-if="tab === 'expenses'" :bill="bill" :name-of="nameOf" :rate-of="rateOf"
                    @edit="openForm" @delete="actions.askDeleteExpense" @restore="split.restoreExpense"
                    @fix-rates="goRateSettings" />
                <TransfersTab v-else-if="tab === 'transfers'" :bill="bill" :name-of="nameOf" :rate-of="rateOf"
                    @fix-rates="goRateSettings" />
                <MembersTab v-else-if="tab === 'members'" :bill="bill" :is-host="roomState.isHost"
                    @add="showAddMember = true" @transfer="actions.transferTo" @kick="actions.kick"
                    @invite="actions.inviteMember" />
                <SettingsTab v-else-if="tab === 'settings'" v-model:name="nameDraft" v-model:base="baseDraft"
                    :bill="bill" :is-host="roomState.isHost" :room-id="roomState.roomId" :invite-link="inviteLink"
                    :foreign-currencies="foreignCurrencies" :rate-of="rateOf" @save="saveSettings"
                    @copy-code="actions.copyCode" @invite="actions.invite" @add-currency="openAddCurrency()"
                    @set-rate="split.setRate" @refresh-rate="split.refreshRate" @delete-room="actions.removeRoom"
                    @leave="actions.leave" />
                <ActivityTab v-else :bill="bill" :name-of="nameOf" />
            </KeepAlive>
        </main>

        <ExpenseForm v-if="form.open" :members="activeMembers" :me-member-id="bill.meMemberId"
            :expense="form.expense" :currencies="formCurrencies" :default-currency="bill.baseCurrency"
            @cancel="form.open = false" @submit="saveExpense" />

        <!-- 帳本設定：有未儲存的變更時，浮在畫面下方的操作列 -->
        <Transition name="savebar">
            <div v-if="settingsDirty && tab === 'settings' && roomState.room" class="sb-savebar" role="region" aria-label="未儲存的變更">
                <span class="sb-savebar__text">有尚未儲存的變更</span>
                <div class="sb-savebar__actions">
                    <button class="btn-ghost" @click="resetSettings">取消</button>
                    <button class="btn-primary" :disabled="!settingsValid" @click="saveSettings">儲存</button>
                </div>
            </div>
        </Transition>

        <AddMemberDialog v-if="showAddMember" @close="showAddMember = false" @submit="addMember" />
        <AddCurrencyDialog v-if="showAddCurrency" :base-currency="bill.baseCurrency" :initial="currencyToAdd"
            :existing="foreignCurrencies.map(c => c.code)" @close="showAddCurrency = false" @submit="addCurrency" />

        <!-- 確認對話框 -->
        <SbModal v-if="confirm" class="sb-modal--confirm" :title="confirm.title" :text="confirm.text" @close="confirm = null">
            <template #actions>
                <button class="btn-ghost" @click="confirm = null">取消</button>
                <button :class="confirm.danger ? 'btn-danger-sm' : 'btn-primary'" @click="actions.runConfirm">{{ confirm.okText || '確定' }}</button>
            </template>
        </SbModal>

        <AppToast :toast="toast" />
        <InviteDialog light />
    </div>
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import AppToast from '@/shared/components/AppToast.vue'
import InviteDialog from '@/shared/components/InviteDialog.vue'
import { useToast } from '@/shared/composables/useToast.js'
import ActivityTab from '../components/ActivityTab.vue'
import AddCurrencyDialog from '../components/AddCurrencyDialog.vue'
import AddMemberDialog from '../components/AddMemberDialog.vue'
import BillHeader from '../components/BillHeader.vue'
import BillTabs from '../components/BillTabs.vue'
import ExpenseForm from '../components/ExpenseForm.vue'
import ExpensesTab from '../components/ExpensesTab.vue'
import MembersTab from '../components/MembersTab.vue'
import NicknameDialog from '../components/NicknameDialog.vue'
import SbModal from '../components/SbModal.vue'
import SettingsTab from '../components/SettingsTab.vue'
import TransfersTab from '../components/TransfersTab.vue'
import { useBillActions } from '../composables/useBillActions.js'
import { useBillEntry } from '../composables/useBillEntry.js'
import { useBillSettings } from '../composables/useBillSettings.js'
import { useSplitBill } from '../composables/useSplitBill.js'
import { currencyOf } from '../data/money.js'
import '../split-bill.css'

const TABS = [
    { id: 'expenses', label: '支出' },
    { id: 'transfers', label: '結算' },
    { id: 'members', label: '成員' },
    { id: 'settings', label: '設定' },
    { id: 'activity', label: '歷史紀錄' },
]
const tab = ref('expenses')

const split = useSplitBill()
const { bill, roomState, nameOf, rateOf, foreignCurrencies } = split

const { toast, showToast } = useToast(3500)
watch(() => bill.errorSeq, () => bill.error && showToast(bill.error, 'error'))

const { needNickname, enter, goHome } = useBillEntry(split, showToast)
const actions = useBillActions(split, { showToast, goHome })
const { confirm, inviteLink } = actions
const {
    nameDraft, baseDraft, settingsDirty, settingsValid, resetSettings, saveSettings,
} = useBillSettings(split, { tab, ask: actions.ask })

// ── 新增／編輯支出 ──────────────────────────────────────────
const activeMembers = computed(() => bill.members.filter(m => !m.leftAt))
const form = reactive({ open: false, expense: null })
// 記帳時可選的幣別：結算幣別 + 管理員新增的外幣（編輯舊支出時保留它原本的幣別）
const formCurrencies = computed(() => {
    const codes = new Set([bill.baseCurrency, ...Object.keys(bill.rates)])
    if (form.expense) codes.add(form.expense.currency)
    return [...codes].map(currencyOf)
})
function openForm(expense) { form.expense = expense; form.open = true }
function saveExpense(payload) {
    form.open = false
    if (payload.expenseId) split.updateExpense(payload)
    else split.addExpense(payload)
}

// ── 新增成員、新增幣別 ──────────────────────────────────────
const showAddMember = ref(false)
function addMember(name) {
    showAddMember.value = false
    split.addVirtualMember(name)
}

const showAddCurrency = ref(false)
const currencyToAdd = ref('')
function openAddCurrency(code = '') {
    currencyToAdd.value = code
    showAddCurrency.value = true
}
function addCurrency(code, rate) {
    showAddCurrency.value = false
    split.setRate(code, rate)
}
async function goRateSettings() {
    tab.value = 'settings'
    await nextTick()
    document.getElementById('sb-currency-settings')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (roomState.isHost) openAddCurrency(bill.missingRates[0])   // 直接帶入缺匯率的幣別，補上匯率即可
}
</script>
