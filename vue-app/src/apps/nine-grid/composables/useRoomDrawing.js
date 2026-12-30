import { ref, reactive, shallowRef, computed, watch } from 'vue'
import { useDrawing } from './useDrawing.js'
import { createDraft } from '../engine/draft.js'
import { photoSheet } from '../engine/photo.js'
import { stripsAround } from '../engine/strips.js'
import { STRIP_BASE } from '../data/constants.js'
import { layoutOf } from '../data/layouts.js'

const RESEND_MS = 3000
const MAX_SENDS = 4
const draft = createDraft('nine-grid-room')

// 多人房裡輪到自己畫的那一格：看線索 3 秒 → 畫 → 按「畫好了」或時間到就送出
export function useRoomDrawing({ game, myId, clock }) {
  const { state, roomState, pictures } = game
  const drawing = reactive(useDrawing({ onChange: () => { if (key.value) draft.save({ key: key.value, steps: drawing.steps }) } }))
  const sentKey = ref('') // 送出過的那一格
  let sentOps = [], sentAt = 0, sends = 0

  const view = computed(() => state.view)
  const task = computed(() => view.value?.tasks[myId.value] ?? null) // { image, cell }
  const layout = computed(() => layoutOf(view.value?.layout))
  const key = computed(() => (task.value ? `${view.value.gameId}/${task.value.image}/${task.value.cell}` : ''))
  const received = computed(() => !!view.value?.submitted.includes(myId.value))
  const active = computed(() => !!key.value && !received.value && sentKey.value !== key.value)
  const looking = computed(() => clock.msUntil(view.value?.lookEndsAt) > 0)
  const leftMs = computed(() => clock.msUntil(looking.value ? view.value.lookEndsAt : view.value?.endsAt))

  function transmit() {
    game.submit(task.value, sentOps)
    sentAt = Date.now()
    sends++
  }
  function submit() {
    if (!active.value || looking.value) return
    sentKey.value = key.value
    sentOps = drawing.finish()
    sends = 0
    transmit()
  }

  // 換一格：同一格有草稿就接著畫（重新整理、斷線重連）
  watch(key, (k) => {
    if (!k) return
    const saved = draft.load()
    drawing.enabled = false
    drawing.reset(layout.value.byId[task.value.cell], saved?.key === k ? saved.steps : [])
  }, { immediate: true })
  watch([key, active, looking], () => {
    if (active.value && !looking.value && !drawing.enabled) drawing.start()
  }, { immediate: true })
  // 外圍的線索：原圖正中央；照片可能還在下載，好了再補上
  const clue = shallowRef(null)
  const source = computed(() => (task.value && task.value.cell !== 'C' ? pictures.topics.value[task.value.image]?.src ?? '' : ''))
  watch([source, () => layout.value.key], async ([src]) => {
    clue.value = null
    if (!src) return
    const sheet = await photoSheet(src, layout.value.byId.C.frame).catch(() => null)
    if (sheet && source.value === src) clue.value = { sheet }
  }, { immediate: true })
  watch(received, (yes) => { if (yes) draft.clear() })

  watch(clock.serverNow, () => {
    if (active.value) {
      if (!looking.value && !leftMs.value) submit()
    } else if (key.value && !received.value && roomState.connected && sends < MAX_SENDS && Date.now() - sentAt > RESEND_MS) {
      transmit() // 送出時剛好斷線，伺服器沒收到
    }
  })

  return {
    drawing, task, layout, active, looking, submit,
    secondsLeft: computed(() => Math.ceil(leftMs.value / 1000)),
    left: computed(() => leftMs.value / Math.max(1, (view.value?.endsAt ?? 0) - (view.value?.lookEndsAt ?? 0))),
    clue,
    strips: computed(() => (task.value?.cell === 'C' ? stripsAround(layout.value, pictures.cells, STRIP_BASE) : [])),
  }
}
