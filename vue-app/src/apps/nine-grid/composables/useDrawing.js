import { ref, shallowRef, computed, reactive } from 'vue'
import { PALETTE, WIDTHS } from '../data/tools.js'
import { UNIT, OVERFLOW, WHITE, LIMITS, clampUnit, lineOps, fillOp, sizeOf, withinLimits } from '../engine/ops.js'
import { createSheet, renderOps, drawOp, drawLine, isSameColor, maskOf, canFillAt } from '../engine/render.js'
import { colorAt } from '../engine/pick.js'

const MIN_MOVE = 3

// 一塊畫布：工具、筆跡、復原重做。
// steps 的每一項是一步（一組 op，很長的一筆會拆成好幾個）；空陣列代表「全部清除」，所以清除也能復原。
export function useDrawing({ onChange = () => {} } = {}) {
  const sheet = createSheet()
  const screen = shallowRef(null) // 畫面上的 canvas，和 sheet 同尺寸，由 CSS 縮放
  const steps = shallowRef([])
  const undone = shallowRef([])
  const tool = ref('pen') // pen | fill | eraser | pick
  const color = ref(PALETTE[0].hex)
  const picked = ref('') // 上次吸到的顏色
  const widths = reactive({ pen: 1, eraser: 3 }) // 畫筆和橡皮擦各記各的粗細
  const enabled = ref(false)
  const full = ref(false)
  let live = null // 正在畫的這一筆
  let picking = null // 正在吸色的手指
  let afterPick = 'pen' // 吸完換回哪個工具
  let startedAt = 0
  let mask           // 切片的填色範圍
  let pen = 1        // 畫筆粗細的倍率

  // 要送出去的步驟：最後一次清除之後的部分
  const ops = computed(() => steps.value.slice(steps.value.findLastIndex(s => !s.length) + 1).flat())
  const inkUsed = computed(() => (ops.value.length ? Math.min(1, sizeOf(ops.value) / LIMITS.bytes) : 0))
  const widthIndex = computed(() => widths[tool.value === 'eraser' ? 'eraser' : 'pen'])

  function paint() {
    const ctx = screen.value?.getContext('2d')
    if (!ctx) return
    ctx.drawImage(sheet.canvas, 0, 0)
    if (live) drawLine(ctx, live.points, live.c, live.w)
  }

  function rebuild() {
    renderOps(ops.value, sheet, mask)
    full.value = false
    paint()
    onChange()
  }

  function commit(step) {
    if (!withinLimits([...ops.value, ...step])) {
      full.value = true
      return paint()
    }
    steps.value = [...steps.value, step]
    undone.value = []
    // 用簡化後的結果重畫，畫的人看到的就是別人會看到的
    for (const op of step) drawOp(sheet, op, mask)
    paint()
    onChange()
  }

  // 點到同色的區域、切片範圍外都不算一步
  function pour(x, y) {
    if (Math.min(x, y) < 0 || Math.max(x, y) > UNIT || !canFillAt(mask, x, y)) return
    if (!isSameColor(sheet, x, y, color.value)) commit([fillOp(x, y, { c: color.value, t: elapsed() })])
  }

  // ── 吸色：按住可以拖著找，放開就換回原本的工具 ──
  function togglePick() {
    if (tool.value === 'pick') { tool.value = afterPick; return }
    afterPick = tool.value === 'fill' ? 'fill' : 'pen'
    tool.value = 'pick'
  }
  function setTool(id) {
    if (id === 'pick') togglePick()
    else tool.value = id
  }
  function pickAt(e) {
    const [x, y] = toUnits(e).map(clampUnit)
    // 自己的紙上被深色蓋住的地方不能吸
    const hex = colorAt(e.currentTarget, e.clientX, e.clientY, canvas => canvas === screen.value && !canFillAt(mask, x, y))
    if (hex) color.value = picked.value = picking.hex = hex
  }

  // ── 手指／滑鼠 ──
  function toUnits(e) {
    const box = screen.value.parentElement.getBoundingClientRect()
    return [(e.clientX - box.left) / box.width * UNIT, (e.clientY - box.top) / box.height * UNIT]
  }
  const elapsed = () => Math.round(performance.now() - startedAt)

  function down(e) {
    if (!enabled.value || live || picking || !e.isPrimary || e.button > 0) return
    if (tool.value === 'pick') {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      picking = { pointerId: e.pointerId, hex: '' }
      return pickAt(e)
    }
    const [x, y] = toUnits(e)
    if (Math.min(x, y) < -OVERFLOW || Math.max(x, y) > UNIT + OVERFLOW) return
    e.preventDefault()
    if (tool.value === 'fill') return pour(clampUnit(x), clampUnit(y))
    e.currentTarget.setPointerCapture(e.pointerId)
    const c = tool.value === 'eraser' ? WHITE : color.value
    live = { pointerId: e.pointerId, c, w: Math.max(1, Math.round(WIDTHS[widthIndex.value].w * pen)), t: elapsed(), points: [clampUnit(x), clampUnit(y)] }
    paint()
  }

  function move(e) {
    if (picking?.pointerId === e.pointerId) return pickAt(e)
    if (live?.pointerId !== e.pointerId) return
    const events = e.getCoalescedEvents?.() ?? []
    for (const each of events.length ? events : [e]) {
      const [x, y] = toUnits(each).map(clampUnit)
      const { points } = live
      if (Math.hypot(x - points.at(-2), y - points.at(-1)) >= MIN_MOVE) points.push(x, y)
    }
    paint()
  }

  function endStroke() {
    if (!live) return
    const { points, c, w, t } = live
    live = null
    commit(lineOps(points, { c, w, t, d: elapsed() - t }))
  }
  const up = (e) => {
    if (live?.pointerId === e.pointerId) endStroke()
    if (picking?.pointerId !== e.pointerId) return
    if (picking.hex && tool.value === 'pick') tool.value = afterPick
    picking = null
  }

  // ── 復原、重做、清除 ──
  function undo() {
    if (live || !steps.value.length) return
    undone.value = [...undone.value, steps.value.at(-1)]
    steps.value = steps.value.slice(0, -1)
    rebuild()
  }
  function redo() {
    if (live || !undone.value.length) return
    steps.value = [...steps.value, undone.value.at(-1)]
    undone.value = undone.value.slice(0, -1)
    rebuild()
  }
  function clear() {
    if (live || !ops.value.length) return
    steps.value = [...steps.value, []]
    undone.value = []
    rebuild()
  }

  // 開始畫新的一格；piece = 哪一塊（data/layouts.js），saved = 草稿裡的步驟
  function reset(piece, saved = []) {
    live = picking = null
    if (tool.value === 'pick') tool.value = afterPick
    mask = maskOf(piece)
    pen = piece?.pen ?? 1
    steps.value = saved
    undone.value = []
    renderOps(ops.value, sheet, mask)
    full.value = false
    paint()
  }
  function start() {
    startedAt = performance.now()
    enabled.value = true
  }
  // 結束這一格並交出步驟；正在畫的那一筆也算
  function finish() {
    endStroke()
    enabled.value = false
    return ops.value
  }

  return {
    steps, undone, ops, tool, color, picked, widths, widthIndex, enabled, full, inkUsed,
    attach(el) { screen.value = el; if (el) paint() },
    setWidth(i) { widths[tool.value === 'eraser' ? 'eraser' : 'pen'] = i },
    setTool, togglePick, down, move, up, undo, redo, clear, reset, start, finish,
  }
}
