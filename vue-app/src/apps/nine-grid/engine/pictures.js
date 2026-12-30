import { ref, shallowRef, shallowReactive } from 'vue'
import { layoutOf } from '../data/layouts.js'
import { createSheet, renderOps, maskOf } from './render.js'
import { edgeDistances } from './bleed.js'

// 這一場的題目與每一格的筆跡。伺服器每一格只送一次，所以要全部留著；
// 重畫好的大圖一格約 1.5 MB，只留目前這一張圖的。
export function createPictures() {
  const gameId = ref(0)
  const topics = shallowRef([])        // { type: 'word', word } 或 { type: 'photo', src, owner }
  const ops = shallowReactive({})      // `圖/格子` → 步驟
  const layouts = shallowReactive({})  // 圖 → 怎麼切（代號），跟著筆跡一起送來
  const cells = shallowReactive({})    // 目前這張圖：格子 → { ops, sheet, distances }
  const shown = ref(-1)                // 目前這張圖是第幾張
  const keyOf = (image, id) => `${image}/${id}`
  const empty = (obj) => { for (const key of Object.keys(obj)) delete obj[key] }

  function begin(id) {
    if (id === gameId.value) return
    gameId.value = id
    topics.value = []
    shown.value = -1
    empty(ops)
    empty(layouts)
    empty(cells)
  }

  function render(id, list) {
    const sheet = renderOps(list, createSheet(), maskOf(layoutOf(layouts[shown.value]).byId[id]))
    cells[id] = { ops: list, sheet, distances: edgeDistances(sheet) }
  }

  // 照片先載好；載不到（剛被刪掉、網路不通）就改成文字，不要讓人對著破圖畫
  function preload(topic, index) {
    if (topic.type !== 'photo') return topic
    const mine = { type: 'photo', src: topic.url, owner: topic.owner }
    const img = new Image()
    img.onerror = () => {
      topics.value = topics.value.map((t, i) => (i === index && t === mine ? { type: 'word', word: '圖片壞了，自由發揮' } : t))
    }
    img.src = topic.url
    return mine
  }

  return {
    gameId, topics, ops, cells, shown,
    reset: () => begin(0),
    setBoard(board) {
      begin(board.gameId)
      topics.value = board.topics.map(preload)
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
