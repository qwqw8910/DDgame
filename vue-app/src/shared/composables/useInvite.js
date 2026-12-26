// 邀請朋友的視窗：QR Code、系統分享、複製連結
//   頁面放一個 <InviteDialog />，任何地方：
//     openInvite({ link, code: 'ABC123' })
import { shallowRef } from 'vue'

const DEFAULTS = { title: '邀請朋友', codeLabel: '房間代碼', code: '', link: '' }

export const inviteState = shallowRef({ ...DEFAULTS, open: false })

/**
 * @param {object} invite
 * @param {string} invite.link         完整網址（用 shareLink 產生）
 * @param {string} invite.code         房號，讓人也能手動輸入
 * @param {string} [invite.title]
 * @param {string} [invite.codeLabel]
 */
export function openInvite(invite) {
  inviteState.value = { ...DEFAULTS, ...invite, open: true }
}

export function closeInvite() {
  inviteState.value = { ...inviteState.value, open: false }
}
