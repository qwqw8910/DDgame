// 設定頁的草稿（帳本名稱、結算幣別）：有變更時頁面下方會浮出儲存列
import { computed, ref, watch } from 'vue'

export function useBillSettings({ bill, roomState, renameRoom, setBaseCurrency }, { tab, ask }) {
    const nameDraft = ref('')
    const baseDraft = ref('')
    watch(() => bill.roomName, (n) => { nameDraft.value = n }, { immediate: true })
    watch(() => bill.baseCurrency, (c) => { baseDraft.value = c }, { immediate: true })

    const nameChanged = computed(() => nameDraft.value.trim() !== (bill.roomName ?? ''))
    const baseChanged = computed(() => !!baseDraft.value && baseDraft.value !== bill.baseCurrency)
    const settingsDirty = computed(() => roomState.isHost && (nameChanged.value || baseChanged.value))
    const settingsValid = computed(() => !nameChanged.value || !!nameDraft.value.trim())

    function resetSettings() {
        nameDraft.value = bill.roomName
        baseDraft.value = bill.baseCurrency
    }
    function saveSettings() {
        if (!settingsDirty.value || !settingsValid.value) return
        if (nameChanged.value) renameRoom(nameDraft.value.trim())
        if (!baseChanged.value) return
        const next = baseDraft.value
        ask({
            title: '更改結算幣別',
            text: `改用 ${next} 結算？現有匯率會全部重設為最新匯率（你手動改過的也會被覆蓋）。`,
            run: () => setBaseCurrency(next),
        })
    }
    // 離開設定頁就放棄未儲存的變更，避免回來時還留著草稿
    watch(tab, (t) => { if (t !== 'settings') resetSettings() })

    return { nameDraft, baseDraft, settingsDirty, settingsValid, resetSettings, saveSettings }
}
