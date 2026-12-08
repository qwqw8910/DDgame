// 環形接力的每一區：地板、牆、塔畫在各自的離屏 canvas（該區有變動才重畫），邊框、標籤、路線每幀畫。
import { isSpecial } from '../../data/gems.js'
import { BOARD_COLOR, countReached } from './boardShared.js'
import { drawCookie, drawGem, drawLevelBadge, drawStops } from './drawGems.js'

const CPX = 32 // 離屏 canvas 每格的像素數

export function createZoneStore(imageOf, clothOf) {
  // data[i]：{ towers: [{id,x,y,kind,level,fresh,rank}], path: [x,y,...], sig, canvas, drawnSig }
  const data = []
  const towers = new Map() // 塔 id → { x, y, kind }（世界座標的格子左上角，射擊線用）

  function sync(relay, steps, imageVersion) {
    towers.clear()
    relay.zones.forEach((z, i) => {
      const list = z.towers.map(([id, x, y, kind, level, fresh, kills]) => ({ id, x, y, kind, level, fresh: !!fresh, rank: countReached(steps, kills) }))
      const sig = `${list.map(t => `${t.id}@${t.x},${t.y}${t.kind}${t.level}${t.fresh ? 1 : 0}${t.rank}`).join('|')}#${imageVersion}`
      const d = (data[i] ??= { canvas: null, drawnSig: null })
      d.towers = list
      d.path = z.path
      d.sig = sig
      const o = relay.layout.zones[i].origin
      for (const t of list) towers.set(t.id, { x: o.x + t.x, y: o.y + t.y, kind: t.kind })
    })
    data.length = relay.zones.length
  }

  function render(i, board, color) {
    const d = data[i]
    if (!d || !board) return
    if (d.drawnSig === d.sig && d.canvas) return
    const size = board.width * CPX
    if (!d.canvas) d.canvas = document.createElement('canvas')
    if (d.canvas.width !== size) { d.canvas.width = size; d.canvas.height = size }
    const c = d.canvas.getContext('2d')
    c.clearRect(0, 0, size, size)
    c.imageSmoothingEnabled = false
    c.drawImage(clothOf(board), 0, 0, size, size)
    c.imageSmoothingEnabled = true

    drawStops(c, imageOf, board, CPX)

    for (const t of d.towers) {
      const x = t.x * CPX
      const y = t.y * CPX
      if (t.kind === 'stone') { drawCookie(c, x, y, CPX); continue }
      // 該區的代表色：塔底與外框
      c.fillStyle = `${color}33`
      c.fillRect(x + CPX * 0.04, y + CPX * 0.04, CPX * 0.92, CPX * 0.92)
      c.strokeStyle = color
      c.lineWidth = Math.max(1.5, CPX * (t.fresh ? 0.1 : 0.06))
      c.strokeRect(x + CPX * 0.06, y + CPX * 0.06, CPX * 0.88, CPX * 0.88)
      drawGem(c, imageOf, t.kind, t.level, x + CPX / 2, y + CPX / 2, CPX * (1 + 0.025 * t.rank))
      if (!isSpecial(t.kind)) drawLevelBadge(c, x, y, CPX, t.level)
      if (t.rank) {
        c.fillStyle = '#F2B632'
        c.strokeStyle = BOARD_COLOR.ink
        c.lineWidth = Math.max(1, CPX * 0.04)
        c.font = `800 ${CPX * 0.32}px 'Noto Sans TC', sans-serif`
        c.strokeText(`★${t.rank}`, x + CPX * 0.74, y + CPX * 0.18)
        c.fillText(`★${t.rank}`, x + CPX * 0.74, y + CPX * 0.18)
      }
    }
    d.drawnSig = d.sig
  }

  return { data, towers, sync, render }
}

// cam 是 useRingCamera 的相機；ring = { imageOf, zoneColor, labelOf }
export function drawRingZones(ctx, store, view, l, simple, cam, watched, showRoutes, ring) {
  const zones = view.relay.zones
  const { scale } = cam
  for (let i = 0; i < l.zones.length; i++) {
    const o = l.zones[i].origin
    if (!cam.visible(o.x, o.y, o.x + l.size, o.y + l.size)) continue
    const color = ring.zoneColor(i)
    const isWatched = i === watched
    if (simple) {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(o.x, o.y, l.size, l.size)
      ctx.fillStyle = `${color}22`
      ctx.fillRect(o.x, o.y, l.size, l.size)
    } else {
      store.render(i, view.board, color)
      const d = store.data[i]
      if (d?.canvas) ctx.drawImage(d.canvas, o.x, o.y, l.size, l.size)
    }
    // 邊框：該區代表色；正在看的那區加粗
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max((isWatched ? 3.5 : 2) / scale, isWatched ? 0.5 : 0.3)
    ctx.strokeRect(o.x, o.y, l.size, l.size)

    const z = zones[i]
    if (simple) {
      // 簡化顯示：區域上方大字區號，下面一行路徑長度
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `800 ${Math.min(64, Math.max(34, scale * 6)) / scale}px 'Noto Sans TC', sans-serif`
      ctx.fillStyle = color
      ctx.globalAlpha = 0.9
      ctx.fillText(ring.labelOf(i), o.x + l.size / 2, o.y + l.size / 2 - 10 / scale)
      ctx.font = `700 ${15 / scale}px 'Noto Sans TC', sans-serif`
      ctx.fillText(`路徑 ${z.pathLength}${z.bot ? '・電腦' : ''}`, o.x + l.size / 2, o.y + l.size / 2 + 26 / scale)
      ctx.globalAlpha = 1
    } else {
      drawZoneBadge(ctx, o, ring.labelOf(i), z, color, scale)
    }
    if (showRoutes) drawRoute(ctx, o, store.data[i]?.path, color, simple, scale)
  }
}

// 每區角落：P1～P6 與目前路徑長度
function drawZoneBadge(ctx, o, name, z, color, scale) {
  const label = `${name}・路徑 ${z.pathLength}${z.bot ? (z.left ? '・已離開' : '・電腦') : ''}`
  const fontPx = Math.max(10, scale * 0.8)
  ctx.font = `700 ${fontPx / scale}px 'Noto Sans TC', sans-serif`
  const w = ctx.measureText(label).width + 12 / scale
  const h = (fontPx + 8) / scale
  ctx.fillStyle = color
  ctx.fillRect(o.x, o.y, w, h)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, o.x + 6 / scale, o.y + h / 2)
}

function drawRoute(ctx, o, path, color, simple, scale) {
  if (!path || path.length < 4) return
  ctx.beginPath()
  for (let k = 0; k < path.length; k += 2) {
    const x = o.x + path[k] + 0.5
    const y = o.y + path[k + 1] + 0.5
    k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
  }
  ctx.strokeStyle = color
  ctx.globalAlpha = simple ? 0.55 : 0.7
  ctx.lineWidth = Math.max(2.5 / scale, simple ? 0.35 : 0.22)
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.globalAlpha = 1
}
