// 盤面最上層的操作提示：合成材料金框、選取中的塔與射程、放塔預覽。兩種盤面的線寬與座標單位不同，各有一個入口。
import { GEM_LOOK, towerImage } from '../../data/gems.js'
import { BOARD_COLOR } from './boardShared.js'
import { drawGem, drawRange, gemSize } from './drawGems.js'

// 合成選位置：材料塔打上金框，點哪一座，合成後的塔就出現在那裡。(ox, oy) 是該區左上角
function drawHighlights(c, towers, ids, ox, oy, cell, lineWidth, inset) {
  for (const id of ids) {
    const t = towers.find(o => o.id === id)
    if (!t) continue
    const x = ox + t.x * cell
    const y = oy + t.y * cell
    c.fillStyle = 'rgba(255,210,63,0.35)'
    c.fillRect(x, y, cell, cell)
    c.strokeStyle = '#E8A800'
    c.lineWidth = lineWidth
    c.strokeRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
  }
}

function drawSelection(c, catalog, selected, ox, oy, cell, rangeWidth, borderWidth) {
  if (selected.kind !== 'stone') drawRange(c, catalog, selected.kind, selected.level, ox + (selected.x + 0.5) * cell, oy + (selected.y + 0.5) * cell, cell, '#4A2C2A', rangeWidth)
  c.strokeStyle = BOARD_COLOR.path
  c.lineWidth = borderWidth
  c.strokeRect(ox + selected.x * cell, oy + selected.y * cell, cell, cell)
}

const isStop = (board, p) => (board.start.x === p.x && board.start.y === p.y) || (board.end.x === p.x && board.end.y === p.y)
  || board.checkpoints.some(s => s.x === p.x && s.y === p.y)

function drawBlocked(c, x, y, cell) {
  c.fillStyle = 'rgba(214,48,90,0.35)'
  c.fillRect(x, y, cell, cell)
}

function drawPreviewLabel(c, label, blocked, x, y, fontSize, lineWidth) {
  c.font = `700 ${fontSize}px sans-serif`
  c.textAlign = 'left'
  c.textBaseline = 'bottom'
  c.lineWidth = lineWidth
  c.strokeStyle = '#4A2C2A'
  c.strokeText(label, x, y)
  c.fillStyle = blocked ? '#FF9AA8' : '#FFFFFF'
  c.fillText(label, x, y)
}

// 一般／合作盤面。maxLabelX 讓預覽文字不超出畫面右緣
export function drawGridOverlays(c, view, catalog, cell, imageOf, pathPreview, highlightIds, selectedId, gem, ghost, maxLabelX) {
  drawHighlights(c, view.towers, highlightIds, 0, 0, cell, Math.max(2.5, cell * 0.14), 1)
  const rangeWidth = Math.max(1, cell * 0.05)
  const selected = view.towers.find(t => t.id === selectedId)
  if (selected) drawSelection(c, catalog, selected, 0, 0, cell, rangeWidth, Math.max(1.5, cell * 0.1))

  if (!gem || !ghost || view.towers.some(t => t.x === ghost.x && t.y === ghost.y)) return
  const cx = (ghost.x + 0.5) * cell
  const cy = (ghost.y + 0.5) * cell
  // 路線預覽：放這格路線變長幾格；會封路就標紅
  const { board } = view
  const inside = ghost.x >= 0 && ghost.y >= 0 && ghost.x < board.width && ghost.y < board.height
  let label = ''
  let blocked = false
  // 合作迷宮 breach：允許堵死（view.breaches 不是 null），不做封路預覽；路線與突破點由伺服器算
  if (inside && !isStop(board, ghost) && view.breaches == null) ({ label, blocked } = pathPreview(view, ghost))
  if (blocked) {
    drawBlocked(c, ghost.x * cell, ghost.y * cell, cell)
  } else {
    drawRange(c, catalog, gem.kind, gem.level, cx, cy, cell, GEM_LOOK[gem.kind].color, rangeWidth)
    drawGem(c, imageOf, gem.kind, gem.level, cx, cy, cell, 0.75)
  }
  if (label) {
    drawPreviewLabel(c, label, blocked, Math.min((ghost.x + 1.1) * cell, maxLabelX), ghost.y * cell, Math.max(11, cell * 0.5), Math.max(3, cell * 0.16))
  }
}

// 環形接力盤面：世界座標（一格 = 1），只畫在操作中的那一區 o；scale 用來把畫面像素換成世界單位
export function drawRingOverlays(c, view, catalog, o, scale, imageOf, pathPreview, highlightIds, selectedId, gem, ghost) {
  drawHighlights(c, view.towers, highlightIds, o.x, o.y, 1, Math.max(3 / scale, 0.14), 0.05)
  const rangeWidth = Math.max(1.5 / scale, 0.05)
  const selected = view.towers.find(t => t.id === selectedId)
  if (selected) drawSelection(c, catalog, selected, o.x, o.y, 1, rangeWidth, Math.max(2 / scale, 0.1))

  if (!gem || !ghost || view.towers.some(t => t.x === ghost.x && t.y === ghost.y)) return
  let label = ''
  let blocked = false
  if (!isStop(view.board, ghost)) ({ label, blocked } = pathPreview(view, ghost))
  const cx = o.x + ghost.x + 0.5
  const cy = o.y + ghost.y + 0.5
  if (blocked) {
    drawBlocked(c, o.x + ghost.x, o.y + ghost.y, 1)
  } else {
    drawRange(c, catalog, gem.kind, gem.level, cx, cy, 1, GEM_LOOK[gem.kind].color, rangeWidth)
    const img = imageOf(towerImage(gem.kind))
    const d = gemSize(gem.kind, gem.level)
    c.globalAlpha = 0.75
    if (img) c.drawImage(img, cx - d / 2, cy - d / 2, d, d)
    c.globalAlpha = 1
  }
  if (label) {
    const size = Math.max(12 / scale, 0.5)
    drawPreviewLabel(c, label, blocked, cx + 0.7, cy - 0.6, size, size * 0.28)
  }
}
