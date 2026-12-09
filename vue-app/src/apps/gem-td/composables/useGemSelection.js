// ================================================================
//  甜點守衛戰 — 選取狀態：選中的甜點格、選中的塔、換位、合成選位
//  純搬移自 GemTdRoomPage：行為不變。頁面傳入需要的唯讀狀態與動作。
// ================================================================
import { ref, computed, watch } from 'vue'

/**
 * @param {object} ctx
 * @param {import('vue').ComputedRef} ctx.view
 * @param {() => object|null} ctx.catalog
 * @param {import('vue').ComputedRef<boolean>} ctx.mine       正在看自己的地圖
 * @param {import('vue').ComputedRef<boolean>} ctx.builderMode 合作迷宮建造者模式
 * @param {import('vue').ComputedRef<string>} ctx.myId
 * @param {{ place, buildAt, swap, combine }} ctx.actions
 * @param {(name: string) => void} ctx.playSfx
 */
export function useGemSelection({ view, catalog, mine, builderMode, myId, actions, playSfx }) {
  const selectedSlot = ref(null)
  const selectedId = ref(null)
  const swapFrom = ref(null)

  const pending = computed(() => view.value?.me?.pending ?? [])
  const activeSlot = computed(() => (
    pending.value.some(g => g.slot === selectedSlot.value) ? selectedSlot.value : pending.value[0]?.slot ?? null
  ))
  const pendingGem = computed(() => (
    view.value?.phase === 'build' && mine.value ? pending.value.find(g => g.slot === activeSlot.value) ?? null : null
  ))

  function clearSelection() {
    selectedId.value = null
    swapFrom.value = null
  }

  function onCell(x, y) {
    if (activeSlot.value === null || !mine.value) return
    if (builderMode.value) {
      // 連點最多 5 顆：每次挑一顆還沒排進去的甜點
      const me = view.value?.builders?.find(b => b.id === myId.value)
      const used = new Set([me?.job?.slot, ...(me?.queue ?? []).map(q => q.slot)])
      const slot = me?.job?.type === 'build' ? pending.value.find(g => !used.has(g.slot))?.slot : activeSlot.value
      if (slot != null) actions.buildAt(slot, x, y)
    }
    else actions.place(activeSlot.value, x, y)
  }

  function onSelectSlot(slot) {
    selectedSlot.value = slot
    playSfx('click')
  }

  // 合成：材料不只一座時，讓玩家選「合成後的塔出現在哪一座材料的位置」（點地圖上金框的塔，或點上方的按鈕）
  const combinePick = ref(null) // { recipeId, ids, name }
  const combineChoices = computed(() => {
    const cp = combinePick.value
    if (!cp) return []
    return cp.ids.map(id => view.value?.towers.find(t => t.id === id)).filter(Boolean)
  })

  function onTower(tower) {
    if (combinePick.value) {
      if (combinePick.value.ids.includes(tower.id)) chooseCombineAt(tower.id)
      else playSfx('click')
      return
    }
    if (swapFrom.value && tower.kind === 'stone') {
      actions.swap(swapFrom.value, tower.id)
      clearSelection()
      return
    }
    selectedId.value = tower.id
    playSfx('click')
  }

  function onCombine(recipeId) {
    const r = view.value?.me?.recipes?.find(x => x.id === recipeId)
    const ids = r?.towerIds ?? []
    if (ids.length <= 1) {
      actions.combine(recipeId, ids[0])
      clearSelection()
      return
    }
    selectedId.value = null
    const c = catalog()
    combinePick.value = { recipeId, ids, name: c?.specials?.[c.recipes.find(x => x.id === recipeId)?.result]?.name ?? '特殊塔' }
  }
  function chooseCombineAt(towerId) {
    const cp = combinePick.value
    if (!cp) return
    combinePick.value = null
    actions.combine(cp.recipeId, towerId)
    clearSelection()
  }
  function cancelCombinePick() { combinePick.value = null }

  // 材料變了（回合結束、還原、別人的地圖）就取消選位置
  watch(() => view.value?.me?.recipes, (rs) => {
    const cp = combinePick.value
    if (cp && !rs?.some(r => r.id === cp.recipeId)) combinePick.value = null
  })
  watch(() => view.value?.phase, () => { combinePick.value = null })
  watch(() => view.value?.watching, clearSelection)

  return {
    selectedSlot, selectedId, swapFrom, combinePick, combineChoices, pending, activeSlot, pendingGem,
    clearSelection, onCell, onSelectSlot, onTower, onCombine, chooseCombineAt, cancelCombinePick,
  }
}
