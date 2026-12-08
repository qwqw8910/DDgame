// 全站共用的確認對話框（取代原生 confirm()）
//   頁面放一個 <ConfirmDialog />，任何地方：
//     const confirm = useConfirm()
//     if (await confirm({ title: '要離開嗎？', confirmText: '離開', danger: true })) ...
import { shallowRef } from 'vue'

const DEFAULTS = { title: '確定嗎？', message: '', confirmText: '確定', cancelText: '取消', danger: false }

export const confirmState = shallowRef({ ...DEFAULTS, open: false })
let _resolve = null

export function settleConfirm(ok) {
  const resolve = _resolve
  if (!resolve) return
  _resolve = null
  confirmState.value = { ...confirmState.value, open: false }
  resolve(ok)
}

function ask(options) {
  settleConfirm(false) // 同時間只問一件事，前一個視為取消
  return new Promise((resolve) => {
    _resolve = resolve
    confirmState.value = { ...DEFAULTS, ...options, open: true }
  })
}

export function useConfirm() {
  return ask
}
