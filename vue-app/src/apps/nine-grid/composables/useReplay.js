import { ref, onUnmounted } from 'vue'
import { parsePath } from '../engine/ops.js'
import { createSheet, clearSheet, drawOp, drawLine, maskOf } from '../engine/render.js'

const TOTAL_MS = 14000

// 依作畫順序重播每一塊的筆跡；每格分到的時間和點數成正比，太少的也至少看得到
export function useReplay({ onFrame, onDone, totalMs = TOTAL_MS }) {
  const current = ref('') // 正在播哪一格
  let frame = 0
  const base = createSheet()
  const view = createSheet()

  function stop() {
    cancelAnimationFrame(frame)
    current.value = ''
  }

  function play(layout, cells) {
    stop()
    const queue = layout.pieces.map((piece) => {
      const { id } = piece
      const ops = (cells[id]?.ops ?? []).map(op => ({ op, points: parsePath(op.p) }))
      return { id, ops, mask: maskOf(piece), weight: Math.max(30, ops.reduce((sum, o) => sum + o.points.length, 0)) }
    })
    const total = queue.reduce((sum, c) => sum + c.weight, 0)
    let index = -1, began = 0, duration = 1, drawn = 0

    function next(time) {
      index++
      if (index >= queue.length) { stop(); return onDone() }
      clearSheet(base)
      current.value = queue[index].id
      began = time
      duration = queue[index].weight / total * totalMs
      drawn = 0
      return true
    }

    function tick(time) {
      if (index < 0 && !next(time)) return
      const { id, ops, mask } = queue[index]
      const all = ops.reduce((sum, o) => sum + o.points.length, 0)
      const progress = Math.min(1, (time - began) / duration)
      let budget = progress * all - ops.slice(0, drawn).reduce((sum, o) => sum + o.points.length, 0)
      // 播完的步驟畫進底圖，正在播的那一筆只畫到一半
      while (drawn < ops.length && budget >= ops[drawn].points.length) {
        budget -= ops[drawn].points.length
        drawOp(base, ops[drawn++].op, mask)
      }
      view.drawImage(base.canvas, 0, 0)
      const partial = ops[drawn]
      const count = Math.floor(budget / 2) * 2
      if (partial?.op.k === 'line' && count >= 2) drawLine(view, partial.points.slice(0, count), partial.op.c, partial.op.w)
      onFrame(id, view)
      if (progress >= 1 && !next(time)) return
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }

  onUnmounted(stop)
  return { current, play, stop }
}
