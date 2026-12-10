// ================================================================
//  甜點守衛戰 — 抬頭資訊（HUD）的衍生值：血量、受傷閃爍、金幣、倒數、步驟提示、下一波摘要
//  純搬移自 GemTdRoomPage：行為不變。含 250ms 時鐘，元件卸載時自動清除。
// ================================================================
import { ref, computed, watch, onUnmounted } from 'vue'
import { canHitAir, MONSTER_TIPS } from '../data/gems.js'

/**
 * @param {object} ctx
 * @param {import('vue').ComputedRef} ctx.view
 * @param {import('vue').ShallowRef} ctx.frame
 * @param {() => object|null} ctx.catalog
 * @param {() => number} ctx.clockOffset   伺服器時間 - 本機時間
 * @param {() => string} ctx.playerId      自己的玩家 id
 * @param {import('vue').ComputedRef<string>} ctx.myId  目前操作的區（單一真人的環形接力是正在看的區）
 * @param {import('vue').ComputedRef<boolean>} ctx.builderMode
 * @param {import('vue').ComputedRef<boolean>} ctx.relayCodexLeft
 */
export function useGemHud({ view, frame, catalog, clockOffset, playerId, myId, builderMode, relayCodexLeft }) {
  // 血量顯示自己的；觀戰者顯示正在看的玩家
  const livesOwner = computed(() => (view.value?.me ? playerId() : view.value?.watching))
  const lives = computed(() => frame.value?.players[livesOwner.value]?.lives ?? view.value?.players[livesOwner.value]?.lives ?? 0)
  // 血量剩 30% 以下：愛心變色並跳動；每次扣血閃一下（動畫在 prefers-reduced-motion 時關掉，顏色變化仍在）
  const livesLow = computed(() => lives.value > 0 && !!view.value?.maxLives && lives.value / view.value.maxLives <= 0.3)
  const hurt = ref(false)
  let hurtTimer = null
  watch(lives, (now, before) => {
    if (before === undefined || now >= before) return
    hurt.value = true
    clearTimeout(hurtTimer)
    hurtTimer = setTimeout(() => { hurt.value = false }, 700)
  })

  // 建造階段：還沒按準備的真人有幾位（電腦控制的區域與已出局的不算）
  const readyStat = computed(() => {
    const v = view.value
    if (!v || v.phase !== 'build') return { done: 0, total: 0 }
    const skip = new Set((v.relay?.zones ?? []).filter(z => z.bot || z.left).map(z => z.id))
    const ids = (v.playerIds ?? []).filter(id => !skip.has(id) && !v.players[id]?.out)
    return { done: ids.filter(id => v.players[id]?.ready).length, total: ids.length }
  })

  const gold = computed(() => (view.value?.me?.gold ?? 0) + (frame.value?.players[myId.value]?.earned ?? 0))

  // 出怪中：標題列直接寫本波是什麼怪，右欄就不用再放一張卡；滑鼠移上去看完整內容與對策
  function waveHint(v) {
    const n = v.nextWave
    const cat = catalog()
    if (n?.test) return { tag: '傷害測試', text: '巨獸（不扣血，盡量打滿傷害）' }
    const rows = (n?.groups ?? []).map((g) => {
      const m = cat?.monsters.find(x => x.id === g.type)
      const trait = g.trait ? cat?.traits[g.trait] : null
      const parts = [`${m?.name ?? g.type} ${g.count} 隻`, `血量 ${g.hp}`]
      if (g.armor) parts.push(`護甲 ${g.armor}`)
      if (m?.flying) parts.push('會飛')
      if (g.leak) parts.push(`漏掉扣 ${g.leak} 血`)
      if (trait) parts.push(trait.name)
      const tip = trait?.tip ?? MONSTER_TIPS[g.type] ?? ''
      return { text: parts.join('，'), full: `${parts.join('，')}${trait ? `（${trait.desc}）` : ''}${tip ? `\n對策：${tip}` : ''}` }
    })
    return { tag: '本波怪物', text: rows.map(r => r.text).join('・'), title: rows.map(r => r.full).join('\n') }
  }

  // 標題列正中間的步驟提示
  const phaseHint = computed(() => {
    const v = view.value
    const me = v?.me
    if (v?.phase === 'wave') return waveHint(v)
    if (v?.phase !== 'build') return null
    if (!me) return { tag: '觀戰', text: '建造階段，等玩家準備' }
    if (me.out) return { tag: '已出局', text: '可以切換看其他人的地圖' }
    if (me.pending.length && builderMode.value) return { tag: '建造階段', text: `選一顆、點地圖，建造者會走過去蓋（右鍵移動）；還剩 ${me.pending.length} 顆` }
    if (me.pending.length) return { tag: '建造階段', text: `點地圖放下 ${me.pending.length} 顆甜點，最後選 1 顆留下` }
    if (me.choosing) return { tag: '建造階段', text: '選 1 顆留下，其餘變成餅乾牆' }
    const tail = readyStat.value.total > 1 ? `（${readyStat.value.done}／${readyStat.value.total} 已準備）` : ''
    if (me.ready) return { tag: '已準備', text: `等待其他玩家${tail}` }
    return { tag: '建造完成', text: `逛逛商店，準備好就開始出怪${tail}` }
  })

  const waveNumber = computed(() => view.value?.nextWave?.number ?? view.value?.wave ?? 0)

  // 環形接力（電腦版）沒有完整預告卡：建造時在標題列波次後面寫一句下一波是什麼，例「螞蟻 10・胡蜂 5（會飛）」
  const waveBrief = computed(() => {
    const v = view.value
    const n = v?.nextWave
    const cat = catalog()
    if (!relayCodexLeft.value || v.phase !== 'build' || !n || !cat) return null
    const info = type => cat.monsters.find(m => m.id === type)
    const groups = n.groups ?? []
    const body = n.test ? '巨獸（不扣血，盡量打滿傷害）' : groups.map(g => `${info(g.type)?.name ?? g.type} ${g.count}${info(g.type)?.flying ? '（會飛）' : ''}`).join('・')
    const towers = v.me?.towers ?? []
    const warn = groups.some(g => info(g.type)?.flying) && towers.length && !towers.some(t => canHitAir(t.kind, cat)) ? '塔都打不到空中！' : ''
    return { body, warn, text: `下一波：${body}${warn ? `　${warn}` : ''}` }
  })

  // 只在有倒數時更新時間：波次中不必每 250ms 重繪整頁
  const nowTick = ref(Date.now())
  const clock = setInterval(() => { if (view.value?.buildEndsAt) nowTick.value = Date.now() }, 250)
  const secondsLeft = computed(() => {
    const ends = view.value?.buildEndsAt
    if (!ends) return null
    return Math.max(0, Math.ceil((ends - (nowTick.value + clockOffset())) / 1000))
  })

  // 準備鈕外圈：建造倒數剩下的比例；沒有倒數時為 null（整圈）
  const ring = computed(() => {
    const total = view.value?.options?.buildSeconds
    return secondsLeft.value !== null && total ? Math.min(1, secondsLeft.value / total) : null
  })

  onUnmounted(() => {
    clearInterval(clock)
    clearTimeout(hurtTimer)
  })

  return { lives, livesLow, hurt, gold, readyStat, phaseHint, waveNumber, waveBrief, secondsLeft, ring }
}
