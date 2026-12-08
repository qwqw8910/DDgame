// 環形接力的背景層：桌面擺設與烤盤。都是靜態的，鏡頭（位置、縮放）、畫布大小與排版都沒變就沿用上一張。
import { drawTableProp } from '../../data/tableware.js'

// ── 桌面擺設：碗盤、刀叉、馬克杯、烤模、餅乾。只畫在區域之間與上下的空桌面（世界座標，跟著鏡頭走）。
//    每個「區距」一組，用編號當種子 → 每次畫都一樣 ──
function seeded(k) {
  let a = (k * 2654435761 + 12345) >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 一個區距（區 + 右邊的空隙）的擺設；位置相對「空隙中心」，隨機翻轉讓每組看起來不一樣
function drawTableTile(c, k, l, dpr) {
  // 背景層會隨鏡頭重畫，用假陰影（不跑 shadowBlur）
  const tableProp = (c2, kind, x, y, s, rot = 0) => drawTableProp(c2, dpr, kind, x, y, s, rot, true)
  const r = seeded(k)
  const fx = r() < 0.5 ? -1 : 1
  const fy = r() < 0.5 ? -1 : 1
  const gx = k * l.pitch + l.pitch / 2
  const at = (dx, dy) => [gx + dx * fx, dy * fy]
  const pool = arr => arr[Math.floor(r() * arr.length)]
  let [x, y] = at(-7, -8)
  tableProp(c, 'plate', x, y, 4.2); tableProp(c, 'fork', x - 6.2 * fx, y, 1.3, 0.08); tableProp(c, 'knife', x + 6.2 * fx, y, 1.3, -0.06);
  [x, y] = at(7, 7); tableProp(c, pool(['bowl', 'jar', 'bowl']), x, y, 5);
  [x, y] = at(-8, 9); tableProp(c, 'mug', x, y, 2.4);
  [x, y] = at(6, -10); tableProp(c, pool(['tin', 'plate', 'tin']), x, y, 1.2);
  [x, y] = at(0, 1); tableProp(c, 'cookie', x, y, 1.5); tableProp(c, 'cookie', x + 2.6 * fx, y + 1.8, 1.1);
  // 區域上下方的空桌面
  [x, y] = at(-18, -21); tableProp(c, 'pin', x, y, 1.6, 0.05);
  [x, y] = at(14, -21); tableProp(c, 'whisk', x, y, 1.8, 0.6);
  [x, y] = at(-14, 21); tableProp(c, 'plate', x, y, 3.6); tableProp(c, 'spoon', x - 5.4 * fx, y, 1.3, 0.1);
  [x, y] = at(17, 20); tableProp(c, 'mug', x, y, 2); tableProp(c, 'cookie', x - 4, y + 2.4, 1.2);
  [x, y] = at(0, 20); tableProp(c, 'bowl', x, y, 3.4);
  [x, y] = at(2, -20); tableProp(c, 'jar', x, y, 2.4)
  // 糖粒
  const cols = ['#FF6B86', '#FFD166', '#6FE0A9', '#7F9BF0', '#FFFFFF']
  for (let i = 0; i < 36; i++) {
    const sx = k * l.pitch + (r() - 0.5) * l.pitch
    const sy = (r() - 0.5) * 50
    if (Math.abs(sy) < l.size / 2 + 1 && Math.abs(sx - k * l.pitch) < l.size / 2 + 1) continue
    c.save(); c.translate(sx, sy); c.rotate(r() * 3); c.fillStyle = cols[i % 5]; c.fillRect(-0.3, -0.08, 0.6, 0.16); c.restore()
  }
}

function drawTableware(c, l, cam, dpr) {
  const vw = cam.cw / cam.scale
  const k0 = Math.floor((cam.x - l.pitch / 2 - 30) / l.pitch)
  const k1 = Math.ceil((cam.x + vw + 30) / l.pitch)
  if (k1 - k0 > 12) return // 縮得很小時整排太密，不畫
  for (let k = k0; k <= k1; k++) drawTableTile(c, k, l, dpr)
}

// 烤盤：銀色金屬邊加一圈落地陰影，讓每一區像放在桌上的一個盤子
function drawTray(c, o, size, scale, dpr) {
  const rim = Math.max(0.55, 7 / scale)
  c.save()
  c.shadowColor = 'rgba(40,20,5,0.5)'
  c.shadowBlur = 18 * dpr
  c.shadowOffsetY = 7 * dpr
  const g = c.createLinearGradient(o.x, o.y, o.x + size, o.y + size)
  g.addColorStop(0, '#E6E9EC')
  g.addColorStop(1, '#A2A8AF')
  c.fillStyle = g
  c.fillRect(o.x - rim, o.y - rim, size + rim * 2, size + rim * 2)
  c.restore()
}

export function createRingBackground() {
  let bgKey = ''
  return {
    // 畫布重新設定尺寸後內容會清空，下一次一定要重畫
    reset() { bgKey = '' },
    draw(c, l, cam, dpr) {
      if (!c) return
      const { x, y, scale, cw, ch } = cam
      const key = `${x},${y},${scale},${cw},${ch},${dpr},${l.zones.length},${l.size},${l.pitch}`
      if (key === bgKey) return
      bgKey = key
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      c.clearRect(0, 0, cw, ch)
      c.setTransform(dpr * scale, 0, 0, dpr * scale, -dpr * scale * x, -dpr * scale * y)
      drawTableware(c, l, cam, dpr)
      for (const z of l.zones) {
        const o = z.origin
        if (cam.visible(o.x, o.y, o.x + l.size, o.y + l.size)) drawTray(c, o, l.size, scale, dpr)
      }
    },
  }
}
