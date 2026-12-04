// ================================================================
//  甜點守衛戰 — 合作迷宮的建造者與施工中的工作（GemBoard 用）
//
// 畫面上的位置往伺服器的最新快照靠過去（10Hz → 平滑）；自己的建造者在送出指令後先用前端預測的位置
// （見 useGemBuilderPrediction.js）。縮得太小（每格 < BUILDER_MIN_CELL 像素）就只畫玩家色圓點加名字。
// 動畫：待機輕輕浮動呼吸；走路一蹦一蹦、落地壓扁、身體往前傾、腳邊揚灰塵；施工時左右搖晃、一下一下敲，
// 工地冒灰塵，完成時一大團。偏好減少動態時全部關掉（只剩位置移動）。
//
//  bst：建造者 id → 畫面位置與動畫狀態 { x, y, vx, speed, phase, stepAt, workAt, job, p }
//  GemBoard 也會讀 bst（鏡頭跟隨、預測的起點），畫面上位置的唯一來源就是它。
// ================================================================
import { BOARD_COLOR } from './boardShared.js'
import { spawnDust } from '../../composables/usePixelFx.js'
import { stopPrediction, stepPrediction, reconcilePrediction } from '../../composables/useGemBuilderPrediction.js'

export const BUILDER_MIN_CELL = 14

/**
 * @param {object} deps
 * @param {(playerIndex: number, color: string) => HTMLCanvasElement|null} deps.builderSprite
 * @param {boolean} deps.reducedMotion
 */
export function createBuilderRenderer({ builderSprite, reducedMotion }) {
  const bst = new Map()

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} o
   *   view, cell（每格像素）, now, dt（秒）, zoom, liveList（即時快照 builders）, catalog, myId,
   *   ownerColors（id → 玩家色）, pred（自己的建造者的前端預測）
   */
  function draw(ctx, { view, cell, now, dt, zoom, liveList, catalog, myId, ownerColors, pred }) {
    const list = view.builders
    if (!list?.length) { bst.clear(); stopPrediction(pred); return }
    const live = new Map((liveList ?? []).map(b => [b.id, b]))
    const k = 1 - Math.exp(-dt * 14)
    const small = zoom * cell < BUILDER_MIN_CELL
    const px = 1 / zoom // 一個螢幕像素有幾個世界單位
    const speedCfg = catalog?.coop?.builderSpeed ?? 4
    const mineView = list.find(b => b.id === myId)
    if (mineView) {
        const s = live.get(mineView.id) ?? mineView
        reconcilePrediction(pred, { x: s.x, y: s.y, job: mineView.job }, now)
        stepPrediction(pred, dt, speedCfg)
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    for (const [i, b] of list.entries()) {
        const color = ownerColors?.[b.id] ?? BOARD_COLOR.ink
        const src = live.get(b.id) ?? b
        const mine = b.id === myId
        let st = bst.get(b.id)
        if (!st) { st = { x: src.x, y: src.y, vx: 0, speed: 0, phase: i * 1.7, stepAt: 0, workAt: 0, job: null, p: 0 }; bst.set(b.id, st) }
        const lastX = st.x
        const lastY = st.y
        if (mine && pred.active) { st.x = pred.x; st.y = pred.y } else { st.x += (src.x - st.x) * k; st.y += (src.y - st.y) * k }
        if (mine && window.__gtBuilderLog) window.__gtBuilderLog.push([now, st.x, st.y, src.x, src.y, pred.active]) // 量測用：畫面位置 vs 伺服器位置
        const step = Math.hypot(st.x - lastX, st.y - lastY)
        st.speed += (step / Math.max(dt, 0.001) - st.speed) * Math.min(1, dt * 12)
        st.vx += ((st.x - lastX) / Math.max(dt, 0.001) - st.vx) * Math.min(1, dt * 10)

        // 要畫的工作：伺服器還沒回報時，自己剛下的指令先用預測的目標格頂著（點了立刻有反應）
        const job = b.job ?? (mine && pred.job ? { ...pred.job, started: false, p: 0 } : null)
        if (job) {
            const jx = job.x * cell
            const jy = job.y * cell
            const demolish = job.type === 'demolish'
            if (job.started) {
                const p = live.get(b.id)?.p ?? job.p
                ctx.fillStyle = `${color}59`
                ctx.fillRect(jx, jy, cell, cell)
                ctx.fillStyle = BOARD_COLOR.ink
                ctx.fillRect(jx, jy + cell * 0.8, cell, cell * 0.2)
                ctx.fillStyle = color
                ctx.fillRect(jx, jy + cell * 0.8, cell * p, cell * 0.2)
                st.p = p
                if (demolish) {
                    ctx.strokeStyle = '#F0506E'
                    ctx.lineWidth = Math.max(2, cell * 0.12)
                    ctx.beginPath()
                    ctx.moveTo(jx + cell * 0.2, jy + cell * 0.2)
                    ctx.lineTo(jx + cell * 0.8, jy + cell * 0.7)
                    ctx.moveTo(jx + cell * 0.8, jy + cell * 0.2)
                    ctx.lineTo(jx + cell * 0.2, jy + cell * 0.7)
                    ctx.stroke()
                }
            } else {
                // 還在路上：虛線框標出目標格，再拉一條虛線連到建造者
                ctx.strokeStyle = color
                ctx.lineWidth = Math.max(1.5, cell * 0.07)
                ctx.setLineDash([cell * 0.2, cell * 0.14])
                ctx.strokeRect(jx + cell * 0.06, jy + cell * 0.06, cell * 0.88, cell * 0.88)
                ctx.beginPath()
                ctx.moveTo(st.x * cell, st.y * cell)
                ctx.lineTo((job.x + 0.5) * cell, (job.y + 0.5) * cell)
                ctx.globalAlpha = 0.5
                ctx.stroke()
                ctx.globalAlpha = 1
                ctx.setLineDash([])
            }
        } else if (mine && pred.active && !pred.job) {
            // 右鍵移動：目的地畫一圈小記號
            ctx.strokeStyle = `${color}B3`
            ctx.lineWidth = Math.max(1.5, cell * 0.07)
            ctx.beginPath()
            ctx.arc(pred.tx * cell, pred.ty * cell, cell * (0.3 + 0.06 * Math.sin(now / 140)), 0, Math.PI * 2)
            ctx.stroke()
        }

        // 施工剛完成：工地噴一大團灰塵（上一幀還在施工、進度快滿，這一幀工作沒了）
        if (st.job && !b.job && st.p > 0.7 && !small && !reducedMotion) spawnDust(st.job.x + 0.5, st.job.y + 0.85, true)
        st.job = b.job?.started ? b.job : null
        if (!b.job?.started) st.p = 0

        const working = !!b.job?.started
        const walking = !working && st.speed > 0.8
        let hop = 0 // 往上離地的高度（格）
        let sx = 1
        let sy = 1
        let rot = 0
        if (!reducedMotion) {
            if (working) {
                const beat = now / 115 + i
                const hit = Math.abs(Math.sin(beat))
                rot = Math.sin(beat * 2) * 0.1 + Math.sign(b.job.x + 0.5 - st.x) * 0.05
                sy = 1 - 0.07 * hit
                sx = 1 + 0.05 * hit
                if (!small && now >= st.workAt) {
                    spawnDust(b.job.x + 0.5 + (Math.random() - 0.5) * 0.4, b.job.y + 0.85)
                    st.workAt = now + 260
                }
            } else if (walking) {
                st.phase += dt * (7 + st.speed * 1.3)
                const w = Math.abs(Math.sin(st.phase))
                hop = w * 0.13
                sy = 1 + (w - 0.5) * 0.1
                sx = 1 - (w - 0.5) * 0.08
                rot = Math.sin(st.phase) * 0.05 + Math.max(-1, Math.min(1, st.vx / speedCfg)) * 0.1
                if (!small && now >= st.stepAt) {
                    spawnDust(st.x, st.y + 0.38)
                    st.stepAt = now + 170
                }
            } else {
                st.phase += dt * 2.4
                const s = Math.sin(st.phase)
                hop = (s * 0.5 + 0.5) * 0.05
                sy = 1 + s * 0.015
                sx = 1 - s * 0.012
            }
        }
        const cx = st.x * cell
        const foot = st.y * cell + cell * 0.36
        const img = small ? null : builderSprite(i, color)
        let labelY
        if (img) {
            ctx.fillStyle = `${color}99`
            ctx.beginPath()
            ctx.ellipse(cx, foot + cell * 0.02, cell * 0.42 * (1 - hop * 0.8), cell * 0.16 * (1 - hop * 0.8), 0, 0, Math.PI * 2)
            ctx.fill()
            ctx.strokeStyle = color
            ctx.lineWidth = Math.max(1.5, cell * 0.07)
            ctx.stroke()
            ctx.save()
            ctx.translate(cx, foot - hop * cell)
            ctx.rotate(rot)
            ctx.scale(sx, sy)
            ctx.drawImage(img, -cell * 0.6, -cell * 1.2, cell * 1.2, cell * 1.2)
            ctx.restore()
            labelY = foot - hop * cell + cell * 0.22
        } else {
            const cy = st.y * cell - hop * cell
            const rad = Math.max(cell * 0.4, 4 * px)
            ctx.fillStyle = color
            ctx.strokeStyle = '#FFFFFF'
            ctx.lineWidth = 1.5 * px
            ctx.beginPath()
            ctx.arc(cx, cy, rad, 0, Math.PI * 2)
            ctx.fill()
            ctx.stroke()
            // 縮小時圓點只差兩三格、名字會疊在一起：名字放在圓點下方，依序往下錯開（上方貼近地圖邊緣會被切掉）
            labelY = cy + rad + (11 * px) * (1 + 1.05 * (i % 3))
        }
        const name = view.names?.[b.id] ?? ''
        if (name && (small || mine || zoom * cell >= 22)) {
            const fs = Math.max(11 * px, cell * 0.38)
            const ty = img ? labelY + fs * 0.7 : labelY
            ctx.font = `700 ${fs}px 'Noto Sans TC', sans-serif`
            ctx.lineJoin = 'round'
            ctx.lineWidth = fs * 0.28
            ctx.strokeStyle = '#FFFFFF'
            ctx.strokeText(name, cx, ty)
            ctx.fillStyle = color
            ctx.fillText(name, cx, ty)
        }
    }
  }

  return { bst, draw }
}
