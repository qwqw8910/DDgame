import { ref, reactive, shallowRef, shallowReactive, computed, watch } from 'vue'
import { useNow } from '@/shared/composables/useNow.js'
import { DRAW_SECONDS, SLICE_PERCENT, STRIP_BASE } from '../data/constants.js'
import { layoutOf, layoutKey as keyOf } from '../data/layouts.js'
import { createSheet, renderOps, maskOf } from '../engine/render.js'
import { stripsAround } from '../engine/strips.js'
import { photoSheet } from '../engine/photo.js'
import { createDraft } from '../engine/draft.js'

const LOOK_MS = 3000
const SETTINGS_KEY = 'nine-grid-try-settings-4'
const DEFAULTS = { mode: 'grid', players: 4, percent: SLICE_PERCENT, timed: true, ...DRAW_SECONDS, strip: STRIP_BASE * 100 }
const draft = createDraft('nine-grid-try-2')

function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) } } catch { return { ...DEFAULTS } }
}

// 單機試畫：丟圖片 → 外圍每一塊只看原圖正中央的一小塊往外畫 → 最後只看四周補中間 → 揭曉
export function useTryGame(drawing) {
  const settings = reactive(loadSettings())
  watch(settings, (s) => {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)) } catch { /* 存不了就用預設值 */ }
  })

  const keyFor = angle => keyOf(settings.mode, settings.players, settings.percent, angle)
  const phase = ref('setup') // setup | handoff | look | draw | reveal
  const turn = ref(0)
  const layoutKey = ref('') // 正在玩的切法；還沒開始就看設定
  const layout = computed(() => layoutOf(layoutKey.value || keyFor(0)))
  const photos = ref([])    // 丟進來的圖片（data URL），開始時隨機抽一張
  const topic = shallowRef(null) // { src }
  const clue = shallowRef(null)  // 原圖正中央那一小塊
  const cells = shallowReactive({}) // 畫完的：id → { ops, sheet }
  const saved = ref(draft.load())
  const deadline = ref(0)
  const now = useNow(100)

  const cellId = computed(() => layout.value.order[turn.value])
  const cell = computed(() => layout.value.byId[cellId.value])
  const totalMs = computed(() => (phase.value === 'look' ? LOOK_MS : settings[cellId.value === 'C' ? 'center' : layout.value.grid ? 'cell' : 'slice'] * 1000))
  const leftMs = computed(() => (deadline.value ? Math.min(totalMs.value, Math.max(0, deadline.value - now.value)) : totalMs.value))
  const secondsLeft = computed(() => Math.ceil(leftMs.value / 1000))
  const strips = computed(() => (cellId.value === 'C' ? stripsAround(layout.value, cells, settings.strip / 100) : []))

  const store = () => draft.save({
    layout: layout.value.key, topic: topic.value, turn: turn.value, steps: drawing.steps,
    cells: Object.fromEntries(Object.entries(cells).map(([id, c]) => [id, c.ops])),
  })

  function finishCell(id, ops) {
    cells[id] = { ops, sheet: renderOps(ops, createSheet(), maskOf(layout.value.byId[id])) }
  }

  async function open(key, src) {
    const sheet = await photoSheet(src, layoutOf(key).byId.C.frame)
    Object.keys(cells).forEach(id => delete cells[id])
    layoutKey.value = key
    topic.value = { src }
    clue.value = { sheet }
  }

  async function begin() {
    const src = photos.value[Math.floor(Math.random() * photos.value.length)]
    await open(keyFor(Math.floor(Math.random() * 100)), src)
    turn.value = 0
    drawing.reset(cell.value)
    phase.value = 'handoff'
    store()
  }

  async function resume() {
    const last = saved.value
    await open(last.layout, last.topic.src)
    for (const [id, ops] of Object.entries(last.cells)) finishCell(id, ops)
    turn.value = last.turn
    drawing.reset(cell.value, last.steps)
    phase.value = cell.value ? 'handoff' : 'reveal'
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
    phase.value = cell.value ? 'handoff' : 'reveal'
    store()
  }

  function restart() {
    draft.clear()
    saved.value = null
    layoutKey.value = ''
    phase.value = 'setup'
  }

  watch(now, (t) => {
    if (!deadline.value || t < deadline.value) return
    if (phase.value === 'look') draw()
    else submit()
  })

  return {
    settings, phase, layout, photos, topic, clue, cells, saved, cellId, totalMs, leftMs, secondsLeft, strips,
    begin, resume, look, submit, restart, store,
  }
}
