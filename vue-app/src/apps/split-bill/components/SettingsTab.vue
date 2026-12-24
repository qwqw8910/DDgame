<template>
    <section class="sset">
        <div class="sset__card">
            <h2 class="sset__heading">分帳設定</h2>
            <div class="sset__panels">
                <div class="sset__panel">
                    <div class="sset__field">
                        <span class="sset__label">帳本名稱</span>
                        <input v-if="isHost" v-model="nameDraft" class="sset__input" maxlength="30"
                            placeholder="例如：日本旅行" aria-label="帳本名稱" @keydown.enter="emit('save')" />
                        <div v-else class="sset__input sset__input--ro">{{ bill.roomName || '（未命名）' }}</div>
                    </div>
                    <div class="sset__field sset__field--top">
                        <span class="sset__label">結算幣別</span>
                        <div class="sset__col">
                            <SbSelect v-if="isHost" v-model="baseDraft" class="sset__select" aria-label="結算幣別" :options="baseOptions" />
                            <div v-else class="sset__input sset__input--ro">{{ bill.baseCurrency }}</div>
                            <p class="sset__hint">所有支出外幣最終換算成「結算幣別」計算成員分帳。{{ isHost ? '' : '（只有管理員可以更改）' }}</p>
                        </div>
                    </div>
                </div>

                <div class="sset__panel">
                    <span class="sset__label sset__label--block">分享帳本</span>
                    <div class="sset__field">
                        <span class="sset__label">帳本代碼</span>
                        <div class="sset__input sset__input--copy">
                            <span class="sset__text">{{ roomId }}</span>
                            <button type="button" class="sset__copy" title="複製帳本代碼" aria-label="複製帳本代碼" @click="emit('copy-code')">
                                <img :src="iconCopy" width="20" height="20" alt="" />
                            </button>
                        </div>
                    </div>
                    <div class="sset__field">
                        <span class="sset__label">帳本連結</span>
                        <div class="sset__input sset__input--copy">
                            <span class="sset__text">{{ inviteLink }}</span>
                            <button type="button" class="sset__copy" title="複製邀請連結" aria-label="複製邀請連結" @click="emit('copy-link')">
                                <img :src="iconCopy" width="20" height="20" alt="" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <CurrencySettings :bill="bill" :is-host="isHost" :foreign-currencies="foreignCurrencies" :rate-of="rateOf"
            @add="emit('add-currency')" @save="(code, rate) => emit('set-rate', code, rate)"
            @refresh="code => emit('refresh-rate', code)" />

        <div v-if="isHost" class="sset__card">
            <div class="sset__stack">
                <h2 class="sset__heading">刪除帳本</h2>
                <p class="sset__body">刪除帳本後，所有成員將無法再存取。<br />即使您與成員使用相同的連結代碼，也無法重新進入已刪除的帳本。</p>
            </div>
            <button class="sset__danger" @click="emit('delete-room')">刪除帳本</button>
        </div>

        <div v-else class="sset__card">
            <button class="sset__leave" @click="emit('leave')">離開帳本</button>
        </div>
    </section>
</template>

<script setup>
// 分帳 — 「設定」頁籤：帳本名稱、結算幣別、分享、匯率、刪除／離開
// 名稱與結算幣別是草稿，由頁面下方的儲存列（useBillSettings）送出
import CurrencySettings from './CurrencySettings.vue'
import SbSelect from './SbSelect.vue'
import { CURRENCIES } from '../data/money.js'
import iconCopy from '../assets/copy.svg'

defineProps({
    bill: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
    roomId: { type: String, default: '' },
    inviteLink: { type: String, default: '' },
    foreignCurrencies: { type: Array, required: true },
    rateOf: { type: Function, required: true },
})
const nameDraft = defineModel('name', { type: String, default: '' })
const baseDraft = defineModel('base', { type: String, default: '' })
const emit = defineEmits([
    'save', 'copy-code', 'copy-link', 'add-currency', 'set-rate', 'refresh-rate', 'delete-room', 'leave',
])

const baseOptions = CURRENCIES.map(c => ({ value: c.code, label: c.label }))
</script>
