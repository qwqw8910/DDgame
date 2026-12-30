import { ref, shallowRef, shallowReactive } from 'vue'
import { SAMPLES } from '../data/constants.js'
import { layoutOf } from '../data/layouts.js'
import { createSheet, renderOps, maskOf } from './render.js'

const sampleTopic = ({ id, title }) => ({ src: `${import.meta.env.BASE_URL}nine-grid/${id}.webp`, credit: title })

// 這一場的題目與每一塊的筆跡。伺服器每一塊只送一次，所以要全部留著；
// 重畫好的大圖一塊約 1.5 MB，只留目前這一張圖的。
export function createPictures() {
  const gameId = ref(0)
  const topics = shallowRef([])        // { src, credit }；src 是空的 = 還在下載
  const ops = shallowReactive({})      // `圖/塊` → 步驟
  const layouts = shallowReactive({})  // 圖 → 怎麼切（代號），跟著筆跡一起送來
  const cells = shallowReactive({})    // 目前這張圖：塊 → { ops, sheet }
  const shown = ref(-1)                // 目前這張圖是第幾張，-1 = 都不用
  let urls = []                        // 下載好的照片，換一場時釋放
  const keyOf = (image, id) => `${image}/${id}`
  const empty = (obj) => { for (const key of Object.keys(obj)) delete obj[key] }

  function begin(id) {
    if (id === gameId.value) return
    gameId.value = id
    urls.forEach(URL.revokeObjectURL)
    urls = []
    topics.value = []
    shown.value = -1
    empty(ops)
    empty(layouts)
    empty(cells)
  }

  function render(id, list) {
    cells[id] = { ops: list, sheet: renderOps(list, createSheet(), maskOf(layoutOf(layouts[shown.value]).byId[id])) }
  }

  // 照片先整張下載：直接用別的網站的網址，畫進 canvas 後就不能吸色了。
  // 載不到（剛被刪掉、網路不通）就換內建圖片，不要讓人對著破圖畫
  async function download(url, credit, index, id) {
    let topic
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(res.status)
      topic = { src: URL.createObjectURL(await res.blob()), credit }
    } catch { topic = sampleTopic(SAMPLES[index % SAMPLES.length]) }
    if (gameId.value !== id) return URL.revokeObjectURL(topic.src)
    urls.push(topic.src)
    topics.value = topics.value.map((t, i) => (i === index ? topic : t))
  }

  return {
    gameId, topics, ops, cells, shown,
    reset: () => begin(0),
    setBoard(board) {
      if (board.gameId === gameId.value && topics.value.length) return // 補拿時重複送來
      begin(board.gameId)
      topics.value = board.topics.map(t => (t.type === 'sample' ? sampleTopic(SAMPLES.find(s => s.id === t.id)) : { src: '', credit: `${t.owner || '玩家'}傳的圖片` }))
      board.topics.forEach((t, i) => { if (t.type === 'photo') download(t.url, topics.value[i].credit, i, board.gameId) })
    },
    addCells({ gameId: id, image, layout, cells: list }) {
      begin(id)
      layouts[image] = layout
      for (const [cell, steps] of Object.entries(list)) {
        ops[keyOf(image, cell)] = steps
        if (image === shown.value) render(cell, steps)
      }
    },
    // 換到第幾張圖
    show(image) {
      if (image === shown.value) return
      shown.value = image
      empty(cells)
      for (const [key, steps] of Object.entries(ops)) {
        const [i, cell] = key.split('/')
        if (Number(i) === image) render(cell, steps)
      }
    },
    layoutOf: image => layoutOf(layouts[image]),
    opsOf: (image, id) => ops[keyOf(image, id)] ?? [],
    missing: (image, ids) => ids.filter(id => !ops[keyOf(image, id)]),
  }
}
