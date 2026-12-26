// 後端閒置會休眠，第一次連線要等它開機（約 10～60 秒）：等太久時換掉載入文字，讓人知道不是壞掉
const STEPS = [
  { after: 3000, text: '正在叫醒伺服器，最多約 1 分鐘…' },
  { after: 60000, text: '比平常久，可以重新整理再試一次' },
]

/**
 * 進房時呼叫；連上後自動換回原本的文字。
 * @param {import('socket.io-client').Socket} socket
 * @param {string} text  原本的載入文字
 * @param {(text: string) => void} setText
 * @returns {() => void} 不等了（離開頁面、重新進房）時呼叫
 */
export function watchSlowStart(socket, text, setText) {
  setText(text)
  if (socket.connected) return () => {}
  const timers = STEPS.map(step => setTimeout(() => setText(step.text), step.after))
  const stop = () => {
    timers.forEach(clearTimeout)
    socket.off('connect', onConnect)
  }
  const onConnect = () => { stop(); setText(text) }
  socket.on('connect', onConnect)
  return stop
}
