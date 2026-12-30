import { ref, reactive, shallowReactive, computed, watch } from 'vue'
import { useNow } from '@/shared/composables/useNow.js'
import { layoutOf, previewKey } from '../data/layouts.js'
import { TRY_PROMPTS } from '../data/tryPrompts.js'
import { createSheet, renderOps, maskOf } from '../engine/render.js'
import { edgeDistances } from '../engine/bleed.js'
import { visibleStrips } from '../engine/strips.js'
import { createDraft } from '../engine/draft.js'

const LOOK_MS = 3000
const SETTINGS_KEY = 'nine-grid-try-settings-2'
const DEFAULTS = { layout: 'grid', slices: 4, timed: true, center: 60, cross: 35, corner: 30, slice: 40, strip: 15 }
const STAGE_SECONDS = ['center', 'cross', 'corner', 'slice'] // 對應 piece.stage
const draft = createDraft('nine-grid-try')

function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) } } catch { return { ...DEFAULTS } }
}

const randomPrompt = (except) => {
  const pool = TRY_PROMPTS.filter(p => p !== except)
  return pool[Math.floor(Math.random() * pool.length)]
}

// 單機試畫的流程：設定 → 每一塊（換手 → 看殘邊 3 秒 → 畫）→ 揭曉
export function useTryGame(drawing) {
  const settings = reactive(loadSettings())
  watch(settings, (s) => {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)) } catch { /* 存不了就用預設值 */ }
  })

  const phase = ref('setup') // setup | handoff | look | draw | reveal
  const turn = ref(0)
  const layoutKey = ref('') // 正在玩的切法；還沒開始就看設定
  const layout = computed(() => layoutOf(layoutKey.value || previewKey(settings.layout, settings.slices)))
  const topic = ref({ type: 'word', word: randomPrompt() }) // 或 { type: 'photo', src }
  const cells = shallowReactive({}) // 畫完的：id → { ops, sheet, distances }
  const saved = ref(draft.load())
  const deadline = ref(0)
  const now = useNow(100)

  const cellId = computed(() => layout.value.order[turn.value])
  const cell = computed(() => layout.value.byId[cellId.value])
  const totalMs = computed(() => (phase.value === 'look' ? LOOK_MS : settings[STAGE_SECONDS[cell.value?.stage ?? 0]] * 1000))
  const leftMs = computed(() => (deadline.value ? Math.max(0, deadline.value - now.value) : totalMs.value))
  const secondsLeft = computed(() => Math.ceil(leftMs.value / 1000))
  const strips = computed(() => (cellId.value ? visibleStrips(layout.value, cellId.value, cells, settings.strip / 100) : []))

  const store = () => draft.save({
    layout: layout.value.key, topic: topic.value, turn: turn.value, steps: drawing.steps,
    cells: Object.fromEntries(Object.entries(cells).map(([id, c]) => [id, c.ops])),
  })

  function finishCell(id, ops) {
    const sheet = renderOps(ops, createSheet(), maskOf(layout.value.byId[id]))
    cells[id] = { ops, sheet, distances: edgeDistances(sheet) }
  }

  function begin() {
    Object.keys(cells).forEach(id => delete cells[id])
    layoutKey.value = previewKey(settings.layout, settings.slices)
    turn.value = 0
    drawing.reset(cell.value)
    phase.value = 'handoff'
    store()
  }

  function resume() {
    const last = saved.value
    topic.value = last.topic
    layoutKey.value = last.layout ?? 'grid'
    for (const [id, ops] of Object.entries(last.cells)) finishCell(id, ops)
    turn.value = last.turn
    drawing.reset(cell.value, last.steps)
    phase.value = turn.value < layout.value.order.length ? 'handoff' : 'reveal'
  }

  function look() {
    phase.value = 'look'
    deadline.value = Date.now() + LOOK_MS
  }

  function draw() {
    phase.value = 'draw'
    deadline.value = settings.timed ? Date.now() + totalMs.value : 0
    drawing.start()
  }

  function submit() {
    if (phase.value !== 'draw') return
    deadline.value = 0
    finishCell(cellId.value, drawing.finish())
    turn.value++
    drawing.reset(cell.value)
    phase.value = turn.value < layout.value.order.length ? 'handoff' : 'reveal'
    store()
  }

  function restart() {
    draft.clear()
    saved.value = null
    layoutKey.value = ''
    phase.value = 'setup'
    if (topic.value.type === 'word') reroll()
  }

  function reroll() { topic.value = { type: 'word', word: randomPrompt(topic.value.word) } }

  watch(now, (t) => {
    if (!deadline.value || t < deadline.value) return
    if (phase.value === 'look') draw()
    else submit()
  })

  return {
    settings, phase, turn, layout, topic, cells, saved, cellId, cell, totalMs, leftMs, secondsLeft, strips,
    begin, resume, look, submit, restart, reroll, store,
    setTopic(value) { topic.value = value },
  }
}
