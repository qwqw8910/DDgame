// ================================================================
//  甜點守衛戰 — Socket.io Composable
//  socket／房間／狀態的共用部分在 shared/composables/createGameClient.js；本檔只處理 gt:* 遊戲事件。
//
//  gt:state 是每人專屬的完整視圖；gt:frame 是正在看的那張地圖的波次快照，
//  頻率高，放 shallowRef 不走深層響應式，由 GemBoard 直接取用。
// ================================================================
import { shallowRef, reactive, ref } from 'vue'
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { APP_ID } from '../data/gems.js'
import { unpackView, WIRE_VERSION } from '../data/wire.js'

const frame = shallowRef(null)
// 合作迷宮建造者的位置與施工進度（約 10Hz，不走深層響應式）
const builders = shallowRef(null)

// 送出中的購買類動作（升品質、補血…）：按下後到伺服器回下一包 gt:state／gt:error 之前，同一個動作不能再按，避免連點重複扣款。
// 1.5 秒保險逾時，伺服器沒回也不會永遠卡住
const pending = reactive(new Set())
let pendingTimer = null
function clearPending() {
  pending.clear()
  clearTimeout(pendingTimer)
  pendingTimer = null
}
function markPending(key) {
  pending.add(key)
  clearTimeout(pendingTimer)
  pendingTimer = setTimeout(clearPending, 1500)
}
// 斷線期間被丟掉的操作次數；頁面監看它來顯示提示
const dropped = ref(0)

function applyView(packed, gem) {
  clearPending()
  const view = unpackView(packed) // 伺服器送來的是壓縮格式（server/gem-td/wire.js）
  // 環形接力整圈只有一份快照，切換視角不必清掉
  const switched = !view.relay && view.watching !== gem.view?.watching
  gem.view = view
  if (view.serverNow) gem.clockOffset = view.serverNow - Date.now()
  if (view.phase !== 'wave' || switched) frame.value = null
  if (view.phase !== 'build') builders.value = null
}

const client = createGameClient({
  namespace: '/gem-td', prefix: 'gt', appId: APP_ID, defaultMaxPlayers: 4,
  socketOptions: { auth: { gtWire: WIRE_VERSION } }, // 看得懂壓縮的 gt:state（見 data/wire.js）
  extraState: {
    catalog: null,
    clockOffset: 0, // 伺服器時間 - 本機時間
  },
  // 觀戰者不會觸發 onPlayerJoined，主動索取型錄與視圖
  syncOnJoin: 'spectator',
  applyView,
  registerExtra(socket, gem) {
    socket.on('gt:catalog', (catalog) => { gem.catalog = catalog })
    socket.on('gt:error', clearPending)
    socket.on('gt:builders', (f) => { builders.value = f })
    // 切換視角的瞬間可能還收到舊地圖的快照
    // 合作迷宮全隊一張圖：每人收到同一份快照，不分觀看的對象
    socket.on('gt:frame', (f) => { if (f.ring || gem.view?.options?.mode === 'coop' || f.owner === gem.view?.watching) frame.value = f })
  },
  onReset() {
    clearPending()
    frame.value = null
    builders.value = null
  },
})

export function useGemTd() {
  const { api, emit: rawEmit } = client.use()

  // 遊戲動作一律走 act：斷線時不送出（socket.io 會把斷線期間的 emit 放進緩衝，重連後一次補送，
  // 玩家早就不想放那格了）；pendingKey 有值時，同一個動作在伺服器回覆前不能重複送。
  function act(event, payload = {}, pendingKey = null) {
    if (!api.roomState.connected) { dropped.value += 1; return false }
    if (pendingKey) {
      if (pending.has(pendingKey)) return false
      markPending(pendingKey)
    }
    rawEmit(event, payload)
    return true
  }

  return {
    ...api,
    frame,
    builders,
    pending,
    dropped,
    requestSync:    () => rawEmit('sync'),
    setOptions:     (options) => act('set-options', { options }),
    watch:          (targetId) => act('watch', { targetId }),
    startGame:      () => act('start'),
    place:          (slot, x, y) => act('place', { slot, x, y }),
    // 合作迷宮建造者：移動（座標是格，可有小數）、指派施工、拆除、取消目前的工作
    moveBuilder:    (x, y) => act('move', { x, y }),
    buildAt:        (slot, x, y) => act('build', { slot, x, y }),
    demolish:       (towerId) => act('demolish', { towerId }),
    cancelJob:      () => act('cancel-job'),
    keep:           (towerId) => act('keep', { towerId }, 'keep'),
    merge:          (towerId) => act('merge', { towerId }, 'merge'),
    combine:        (recipeId, towerId) => act('combine', { recipeId, towerId }, 'combine'),
    upgradeQuality: () => act('upgrade-quality', {}, 'upgrade-quality'),
    buyLife:        () => act('buy-life', {}, 'buy-life'),
    reroll:         () => act('reroll', {}, 'reroll'),
    makeWish:       (category, stacks) => act('wish', { category, stacks }, 'wish'),
    upgradeResearch: (track) => act('research', { track }, `research:${track}`),
    removeStone:    (towerId) => act('remove-stone', { towerId }),
    swap:           (towerId, stoneId) => act('swap', { towerId, stoneId }),
    undo:           () => act('undo'),
    ready:          () => act('ready', {}, 'ready'),
    setSpeed:       (speed) => act('set-speed', { speed }),
    setPaused:      (paused) => act('set-paused', { paused }),
    castSkill:      (skill) => act('skill', { skill }),
    bossWave:       () => act('boss-wave'),
    finishNow:      () => act('finish-now'),
    restart:        () => act('restart'),
  }
}
