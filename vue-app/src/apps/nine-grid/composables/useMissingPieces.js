import { watch, onUnmounted } from 'vue'

const WAIT_MS = 700 // 筆跡通常比狀態先到；等一下還沒有才去要

// 對照狀態檢查手上缺哪些題目與筆跡，缺的跟伺服器補拿（重新整理、斷線、中途觀戰）
export function useMissingPieces(game) {
  const { state, pictures } = game
  let timer = 0

  // 畫外圍只看原圖，用不到別人的筆跡；補中間要看自己那張，揭曉後看目前這張
  const showingOf = v => (v.phase === 'outer' ? -1 : v.imageIndex)

  function check() {
    const v = state.view
    if (!v || v.phase === 'waiting') return
    const board = pictures.gameId.value !== v.gameId || !pictures.topics.value.length
    const wanted = v.allAuthors ?? (showingOf(v) < 0 ? {} : { [v.imageIndex]: v.authors })
    const lacks = Object.entries(wanted)
      .map(([image, authors]) => ({ image: Number(image), cells: pictures.missing(Number(image), Object.keys(authors)) }))
      .filter(l => l.cells.length)
    if (board) game.load({ board: true })
    lacks.forEach(l => game.load(l))
    if (board || lacks.length) schedule(3000)
  }
  function schedule(ms) {
    clearTimeout(timer)
    timer = setTimeout(check, ms)
  }

  watch(() => state.view, (v) => {
    if (!v) return
    if (v.phase === 'waiting') return pictures.reset()
    pictures.show(showingOf(v))
    schedule(WAIT_MS)
  }, { immediate: true })
  // 新的一場開始時 pictures 會清空，要重新指定目前是第幾張
  watch(pictures.gameId, () => { if (state.view && state.view.phase !== 'waiting') pictures.show(showingOf(state.view)) })
  onUnmounted(() => clearTimeout(timer))
}
