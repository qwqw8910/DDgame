// 擺盤模式：把規則發出的事件變成手感（粒子、音效、飄字、橫幅）與第一次才出現的提示
import { ref, reactive, onUnmounted } from 'vue'
import { KINDS, WAVES } from '@gt-plates/index.mjs'

const CRUMB = { normal: '#8A4B2A', fast: '#C9A520', swarm: '#7D8596', armored: '#2F3F6B', air: '#6A4FB5', boss: '#C4202E' }
const COOKIE = '#EFBE7C', GOLD = '#F2B632', GOLD_INK = '#B07800'

/** fx = 粒子；sfx = 音效；save、persist = 存檔（記住看過哪些提示） */
export function usePlatesFeel({ fx, sfx, save, persist }) {
  const tip = reactive({ text: '', on: false })
  const banner = ref(null) // { text, key }：換 key 就重播動畫
  let tipTimer = 0, turnTimer = 0

  /** ms = 0：一直顯示到 hideTip */
  function showTip(text, ms = 2600) {
    clearTimeout(tipTimer)
    tip.text = text
    tip.on = !!text
    if (ms) tipTimer = setTimeout(() => { tip.on = false }, ms)
  }
  function hideTip() { clearTimeout(tipTimer); tip.on = false }
  function tipOnce(id, text) {
    if (save.tips[id]) return
    save.tips[id] = 1
    persist()
    showTip(text)
  }
  const showBanner = (text) => { banner.value = { text, key: performance.now() } }

  const handlers = {
    place(S, e, now) {
      fx.marks.born.set(e.id, now)
      e.cells.forEach(([x, y]) => fx.burst(x, y + 0.3, COOKIE, 5, 1.6))
      sfx.play('place'); fx.kick(0.05); sfx.haptic(12)
      if (e.gain > 0) fx.text(e.x, e.y - 0.5, `路多 ${e.gain} 步`, { color: '#1F8A4C', size: 0.36, life: 1 })
    },
    merge(S, e, now) {
      fx.marks.born.set(e.id, now)
      fx.ring(e.x, e.y, GOLD, 1.4); fx.burst(e.x, e.y, GOLD, 16, 3.4)
      sfx.play('merge'); fx.kick(0.08); sfx.haptic([10, 30, 20])
      fx.text(e.x, e.y - 0.5, e.plus ? `強化 +${e.plus}` : e.level >= 3 ? '滿級！' : `${e.level} 級！`, { color: GOLD_INK, size: 0.46, life: 1 })
    },
    evolve(S, e, now) {
      const k = KINDS[e.kind]
      fx.marks.born.set(e.id, now)
      fx.freezeFrame(0.28); fx.kick(0.25)
      fx.ring(e.x, e.y, k.color, 3.2, 0.7, true); fx.ring(e.x, e.y, '#fff', 2.2, 0.5)
      fx.burst(e.x, e.y, k.color, 34, 5); fx.burst(e.x, e.y, GOLD, 20, 4)
      sfx.play('evolve'); sfx.haptic([30, 40, 80]); showBanner(`${k.evoName}！`)
    },
    shot(S, e, now) {
      const { color } = KINDS[e.kind]
      fx.marks.pop.set(e.id, now)
      for (const [x, y] of e.to) {
        fx.bolt(e.x, e.y - 0.2, x, y, color, 0.07 + e.level * 0.018)
        if (e.splash) fx.ring(x, y, color, e.splash, 0.28, true)
      }
      sfx.play('shot')
    },
    hit(S, e, now) {
      fx.marks.hit.set(e.id, now)
      if (!e.crit) return
      fx.text(e.x + (Math.random() - 0.5) * 0.4, e.y - 0.4, Math.round(e.dmg).toLocaleString(), { color: '#D6305A', size: 0.42 })
      fx.kick(0.04)
    },
    kill(S, e) {
      fx.burst(e.x, e.y, CRUMB[e.type], e.boss ? 40 : 9, e.boss ? 5 : 2.6); fx.burst(e.x, e.y, COOKIE, e.boss ? 24 : 3, 2.4)
      sfx.play('kill', { combo: e.combo })
      if (e.combo % 10 === 0 || e.boss) fx.text(e.x, e.y - 0.3, `+${e.pts}`, { color: GOLD_INK, size: 0.36 })
      if (!e.boss) return
      fx.freezeFrame(0.16); fx.kick(0.3); fx.ring(e.x, e.y, CRUMB.boss, 2.6, 0.6, true)
      showBanner('女王蟻倒下！'); sfx.play('evolve')
    },
    pop(S, e) { fx.ring(e.x, e.y, '#D6305A', 1.1, 0.25, true) },
    bite(S, e, now) {
      const { cake } = S.map
      fx.marks.bite = now
      fx.kick(e.boss ? 0.32 : 0.16); fx.burst(cake.x, cake.y, '#FFB3C4', 14, 3)
      fx.text(cake.x, cake.y - 0.6, `−${e.n}`, { color: '#B8244A', size: 0.6, life: 1 })
      sfx.play('bite'); sfx.haptic(70)
    },
    deal(S, e) { if (S.wave === 0) showTip(`再擺 ${e.left} 盤，蟲子就會出來`) },
    wave(S, e) {
      const types = e.groups.map(([t]) => t)
      fx.marks.hit.clear()
      if (types.includes('boss')) { showBanner(e.n === WAVES ? '最後一波！' : '女王蟻來了'); sfx.play('boss') }
      if (e.n === 1) turnTimer = setTimeout(() => tipOnce('turn', '點一下盤子可以轉方向'), 1500)
      else if (types.includes('air')) tipOnce('air', '胡蜂不走迷宮，會直線飛向蛋糕')
      else if (e.n === 3) tipOnce('maze', '用餅乾把路排成彎的，蟲子走越久越好')
      else if (S.plates.some(p => S.towers.some(t => t.kind === p.kind))) tipOnce('merge', '同款疊在一起就會升級，金框的盤子可以疊')
    },
    hot(S, e) { fx.text((S.map.cols - 1) / 2, 1, `趁熱上桌 +${e.coins} 金`, { color: GOLD_INK, size: 0.42, life: 1.2 }); sfx.play('coin') },
    freeze(S) { fx.ring((S.map.cols - 1) / 2, (S.map.rows - 1) / 2, '#8FD3F5', S.map.rows, 0.6, true); sfx.play('freeze'); fx.kick(0.12) },
    dig(S, e) { fx.burst(e.x, e.y, COOKIE, 14, 2.6); sfx.play('place') },
    offer() { sfx.play('offer') },
    over(S, e) { sfx.play(e.win ? 'win' : 'lose') },
  }
  /** now = 畫面時間（秒） */
  const feel = (S, e, now) => handlers[e.e]?.(S, e, now)
  function resetFeel() { clearTimeout(turnTimer); hideTip(); banner.value = null; fx.clear() }

  onUnmounted(() => { clearTimeout(tipTimer); clearTimeout(turnTimer) })
  return { tip, banner, showTip, hideTip, feel, resetFeel }
}
