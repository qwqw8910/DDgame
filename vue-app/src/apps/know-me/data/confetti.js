// 猜中時的彩帶：隨機色粒子，3 秒後自動移除（動畫 confetti-fall 在 assets/styles/keyframes.css）
const COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6']

export function confetti() {
  const container = document.createElement('div')
  container.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:9999'
  document.body.appendChild(container)
  for (let i = 0; i < 60; i++) {
    const el = document.createElement('div')
    el.style.cssText = `
      position:absolute;top:-10px;left:${Math.random() * 100}%;
      width:8px;height:8px;border-radius:50%;
      background:${COLORS[Math.floor(Math.random() * COLORS.length)]};
      animation:confetti-fall 2s ${Math.random() * 0.5}s ease-in forwards;
    `
    container.appendChild(el)
  }
  setTimeout(() => container.remove(), 3000)
}
