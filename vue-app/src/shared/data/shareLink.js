// 要貼給別人的連結：<網站>/i/<appId>/#<站內路徑>
// i/<appId>/ 是有封面與標題的預覽頁（build/invitePages.js 產生），打開後會轉到 # 後面的頁面。
// 房號放在 # 後面，聊天軟體抓預覽時不會送出去。
/**
 * @param {string} appId  manifest 的 id
 * @param {string} path   站內路徑，例：'/werewolf?room=ABC123'
 */
export function shareLink(appId, path) {
  return `${window.location.origin}${import.meta.env.BASE_URL}i/${appId}/#${path}`
}
