// 一般／合作盤面的打擊感（Juice）：受擊閃白、暴擊數字、螢幕震動、輕量退場、主動技能全圖特效。
// 每個元件實例一份狀態。
import { GEM_LOOK, MONSTER_LOOK, monsterImage } from '../../data/gems.js'
import { spawnHit, spawnDeath } from '../../composables/usePixelFx.js'
import { BOARD_COLOR } from './boardShared.js'

export const FLASH_MS = 90
const POP_MS = 700
const MAX_POPS = 24
const MAX_GHOSTS = 30 // 同時播放的輕量退場上限
const MAX_BURSTS = 4 // 同一幀最多幾個 pixelfx 爆點
const GHOST_MS = 280
// 主動技能特效：全圖染色＋擴散光環＋粒子
const SKILL_FX_MS = 1100
const SKILL_FX = {
  freeze: { tint: '#9BD8FF', ring: '#E6F6FF', spark: '#FFFFFF' },
  stun: { tint: '#FFD25A', ring: '#FFF1B8', spark: '#FFB300' },
}
const STUN_RINGS = [0, 0.18]
const FREEZE_RINGS = [0]

function compactDamage(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e4) return `${Math.round(n / 1e3)}K`
  return String(n)
}

export function createJuice(reducedMotion) {
  const ghosts = [] // 輕量退場 { type, x, y, born }
  const flashes = new Map() // monsterId → 閃白結束時間
  const pops = [] // 傷害數字 { x, y, text, born }
  const skillFx = [] // { id, born }
  const offset = { x: 0, y: 0 } // 這一幀的震動位移（px）
  let shakeAmp = 0 // 格；每幀衰減
  let prevSk = null

  function shake(amount) {
    if (!reducedMotion) shakeAmp = Math.min(0.5, Math.max(shakeAmp, amount))
  }

  function playSkillFx(id) {
    skillFx.push({ id, born: performance.now() })
    if (id === 'stun') shake(0.28)
  }

  // frame.sk 的冷卻突然增加＝有人施放
  function watchSkills(sk) {
    if (sk && prevSk) sk.forEach((v, i) => { if (v > prevSk[i]) playSkillFx(i === 0 ? 'freeze' : 'stun') })
    prevSk = sk ? [...sk] : null
  }

  function resetJuice() {
    skillFx.length = 0
    prevSk = null
    flashes.clear()
    pops.length = 0
    ghosts.length = 0
    shakeAmp = 0
  }

  // 被打死的蟲子。bursts 是這一幀已經放了幾個 pixelfx 爆點，回傳更新後的數量
  // 退場分級：大怪與甲蟲才用 pixelfx 爆點（同一幀最多 MAX_BURSTS 個），其餘走便宜的 canvas 小動畫；偏好減少動態時一律不播
  function monsterDied(type, m, now, bursts) {
    const big = type === 'boss' || type === 'titan'
    if (!reducedMotion) {
      if (big || (type === 'armored' && bursts < MAX_BURSTS)) {
        spawnDeath(m.x, m.y)
        bursts++
      } else {
        if (ghosts.length >= MAX_GHOSTS) ghosts.shift()
        ghosts.push({ type, x: m.x, y: m.y, born: now })
      }
    }
    // 大型怪倒下要有份量
    if (big) shake(0.3)
    return bursts
  }

  function hit(monsterId, target, tower, crit, dealt, now) {
    flashes.set(monsterId, now + FLASH_MS)
    spawnHit(target.x, target.y, Math.atan2(target.y - tower.y, target.x - tower.x), GEM_LOOK[tower.kind]?.color ?? '#ffffff')
    if (crit) {
      if (pops.length >= MAX_POPS) pops.shift()
      pops.push({ x: target.x, y: target.y, text: `${compactDamage(dealt)}!`, born: now })
      shake(0.1)
    }
  }

  const active = () => pops.length > 0 || skillFx.length > 0 || ghosts.length > 0 || shakeAmp > 0.002

  // 震動：整張地圖隨機偏移，幅度每幀衰減
  function stepShake(cell, dt) {
    offset.x = 0
    offset.y = 0
    if (shakeAmp > 0.002) {
      offset.x = (Math.random() * 2 - 1) * shakeAmp * cell
      offset.y = (Math.random() * 2 - 1) * shakeAmp * cell
      shakeAmp *= Math.pow(0.001, dt) // 約 0.33 秒衰減到千分之一以下
    } else {
      shakeAmp = 0
    }
  }

  // 輕量退場：依怪物種類換不同收尾，只用 canvas 變形，不產生新節點
  //   工蟻縮小淡出、疾行甲蟲旋轉縮小、碎屑蟲膨脹破掉、胡蜂墜落
  function drawGhosts(ctx, imageOf, cell, now) {
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i]
      const k = (now - g.born) / GHOST_MS
      if (k >= 1) {
        ghosts.splice(i, 1)
        continue
      }
      const look = MONSTER_LOOK[g.type] ?? MONSTER_LOOK.normal
      const r = cell * look.size
      let scale = 1 - k * 0.8
      let rot = 0
      let dy = 0
      if (g.type === 'fast') {
        rot = k * Math.PI * 3
      } else if (g.type === 'swarm') {
        scale = 1 + k * 0.6
      } else if (g.type === 'air') {
        dy = k * k * cell * 0.9
        rot = k * 0.8
      }
      ctx.save()
      ctx.globalAlpha = 1 - k
      ctx.translate((g.x + 0.5) * cell, (g.y + 0.5) * cell + dy)
      ctx.rotate(rot)
      ctx.scale(scale, scale)
      const img = imageOf(monsterImage(g.type))
      if (img) {
        ctx.drawImage(img, -r * 1.25, -r * 1.25, r * 2.5, r * 2.5)
      } else {
        ctx.fillStyle = look.color
        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
  }

  function drawPops(ctx, cell, now) {
    if (!pops.length) return
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i]
      const k = (now - p.born) / POP_MS
      if (k >= 1) {
        pops.splice(i, 1)
        continue
      }
      // 先彈大再回到正常大小，往上飄並淡出
      const pop = k < 0.15 ? 1 + (1 - k / 0.15) * 0.5 : 1
      const size = cell * 0.62 * pop
      const x = (p.x + 0.5) * cell
      const y = (p.y + 0.5) * cell - cell * (0.5 + k * 0.9)
      ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4
      ctx.font = `800 ${size}px 'Noto Sans TC', sans-serif`
      ctx.lineWidth = Math.max(2, size * 0.2)
      ctx.strokeStyle = BOARD_COLOR.ink
      ctx.strokeText(p.text, x, y)
      ctx.fillStyle = '#FFD23F'
      ctx.fillText(p.text, x, y)
    }
    ctx.globalAlpha = 1
  }

  // size 是畫布邊長
  function drawSkillFx(ctx, size, now) {
    for (let i = skillFx.length - 1; i >= 0; i--) {
      const fx = skillFx[i]
      const t = (now - fx.born) / SKILL_FX_MS
      if (t >= 1) { skillFx.splice(i, 1); continue }
      const look = SKILL_FX[fx.id]
      const fade = 1 - t
      const c = size / 2
      ctx.save()
      // 全圖染色：很快亮起、慢慢退
      ctx.globalAlpha = (t < 0.12 ? t / 0.12 : fade) * (fx.id === 'stun' ? 0.28 : 0.24)
      ctx.fillStyle = look.tint
      ctx.fillRect(0, 0, size, size)
      if (!reducedMotion) {
        // 擴散光環：暈眩兩圈，冰凍一圈
        for (const delay of fx.id === 'stun' ? STUN_RINGS : FREEZE_RINGS) {
          const rt = Math.min(1, Math.max(0, (t - delay) / 0.7))
          if (rt <= 0) continue
          ctx.globalAlpha = (1 - rt) * 0.9
          ctx.strokeStyle = look.ring
          ctx.lineWidth = Math.max(2, size * 0.02 * (1 - rt) + 1)
          ctx.beginPath()
          ctx.arc(c, c, rt * size * 0.75, 0, Math.PI * 2)
          ctx.stroke()
        }
        // 粒子：冰凍是往下飄的雪花，暈眩是往外迸的火花
        ctx.fillStyle = look.spark
        for (let k = 0; k < 28; k++) {
          const rx = (Math.sin(k * 12.9898) * 43758.5453) % 1
          const ry = (Math.sin(k * 78.233) * 12345.6789) % 1
          const ax = Math.abs(rx)
          const ay = Math.abs(ry)
          let px, py
          if (fx.id === 'freeze') {
            px = ax * size + Math.sin(t * 6 + k) * size * 0.012
            py = ((ay + t * 0.35) % 1) * size
          } else {
            const ang = (k / 28) * Math.PI * 2
            const dist = t * size * (0.2 + ax * 0.45)
            px = c + Math.cos(ang) * dist
            py = c + Math.sin(ang) * dist
          }
          const r = size * (0.004 + ay * 0.006)
          ctx.globalAlpha = fade * 0.9
          ctx.beginPath()
          ctx.arc(px, py, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.restore()
    }
  }

  return { flashes, offset, shake, watchSkills, resetJuice, monsterDied, hit, active, stepShake, drawGhosts, drawPops, drawSkillFx }
}
