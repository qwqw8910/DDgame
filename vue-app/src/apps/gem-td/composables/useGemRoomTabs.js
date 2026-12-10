// ================================================================
//  甜點守衛戰 — 房間頁的版面分頁狀態：電腦版右上頁籤（環形接力）、手機分頁、平板圖鑑、玩家抽屜、更多選單
//  純搬移自 GemTdRoomPage：行為不變。
// ================================================================
import { ref, computed } from 'vue'

export const PHONE_TABS = [
  { id: 'place', label: '放置' },
  { id: 'tower', label: '塔' },
  { id: 'recipes', label: '圖鑑' },
  { id: 'shop', label: '商店' },
  { id: 'status', label: '戰況' },
]

/**
 * @param {object} ctx
 * @param {import('vue').ComputedRef} ctx.view
 * @param {() => object|null} ctx.catalog
 * @param {() => string} ctx.playerId
 * @param {import('vue').Ref<boolean>} ctx.isWide
 * @param {import('vue').Ref<boolean>} ctx.isLg
 * @param {import('vue').ComputedRef<number>} ctx.readyFavs  可以合成的最愛數
 */
export function useGemRoomTabs({ view, catalog, playerId, isWide, isLg, readyFavs }) {
  const showRecipes = ref(false) // 平板：合成表的開關
  const playersOpen = ref(false) // 環形接力：左側玩家抽屜
  const menuOpen = ref(false)
  const relayTab = ref('build')
  const phoneTab = ref('place')
  const phoneShow = (...tabs) => (tabs.includes(phoneTab.value) ? '' : 'max-sm:hidden')

  // 商店分頁的提示點：品質升級或補血買得起（跟電腦版右欄「商店」頁簽的點同一個條件）
  const shopAfford = computed(() => {
    const me = view.value?.me
    if (view.value?.phase !== 'build' || !me || me.out) return false
    const quality = catalog().qualityCosts[me.quality - 1]
    const lives = view.value.players[playerId()]?.lives ?? 0
    const life = !view.value.nextWave?.test && lives < view.value.maxLives && me.gold >= me.lifeCost
    return (!!quality && me.gold >= quality) || life
  })

  // 電腦版（≥1024）：合成表固定放左欄，右上頁籤就不再有「圖鑑」
  const codexLeft = computed(() => isLg.value && !!view.value?.board)
  // 環形接力另外把波次預告收成標題列一行
  const relayCodexLeft = computed(() => !!view.value?.relay && isLg.value && !!view.value?.board)
  // 電腦版（所有模式）：右上頁籤（操作／商店；環形接力多一個戰況；直放平板多一個圖鑑）；沒有的頁籤（例：出怪中沒有商店）自動退回「操作」
  const relayTabs = computed(() => {
    const me = view.value?.me
    const canShop = view.value?.phase === 'build' && !!me && !me.out
    return [
      { id: 'build', label: '操作' },
      ...(canShop ? [{ id: 'shop', label: '商店', dot: shopAfford.value }] : []),
      ...(codexLeft.value ? [] : [{ id: 'codex', label: '圖鑑', dot: readyFavs.value > 0 }]),
      ...(view.value?.relay ? [{ id: 'stats', label: '戰況' }] : []),
    ]
  })
  const relayPanelTab = computed(() => {
    if (!view.value?.board || !isWide.value) return ''
    return relayTabs.value.some(t => t.id === relayTab.value) ? relayTab.value : 'build'
  })

  return { showRecipes, playersOpen, menuOpen, relayTab, phoneTab, phoneShow, shopAfford, codexLeft, relayCodexLeft, relayTabs, relayPanelTab }
}
