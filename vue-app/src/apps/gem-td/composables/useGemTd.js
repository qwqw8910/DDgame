// ================================================================
//  甜點守衛戰 — Socket.io Composable
//  socket／房間／狀態的共用部分在 shared/composables/createGameClient.js；本檔只處理 gt:* 遊戲事件。
//
//  gt:state 是每人專屬的完整視圖；gt:frame 是正在看的那張地圖的波次快照，
//  頻率高，放 shallowRef 不走深層響應式，由 GemBoard 直接取用。
// ================================================================
import { shallowRef } from 'vue'
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { APP_ID } from '../data/gems.js'
import { unpackView, WIRE_VERSION } from '../data/wire.js'

const frame = shallowRef(null)
// 合作迷宮建造者的位置與施工進度（約 10Hz，不走深層響應式）
const builders = shallowRef(null)

function applyView(packed, gem) {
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
    socket.on('gt:builders', (f) => { builders.value = f })
    // 切換視角的瞬間可能還收到舊地圖的快照
    // 合作迷宮全隊一張圖：每人收到同一份快照，不分觀看的對象
    socket.on('gt:frame', (f) => { if (f.ring || gem.view?.options?.mode === 'coop' || f.owner === gem.view?.watching) frame.value = f })
  },
  onReset() {
    frame.value = null
    builders.value = null
  },
})

export function useGemTd() {
  const { api, emit } = client.use()
  return {
    ...api,
    frame,
    builders,
    setOptions:     (options) => emit('set-options', { options }),
    watch:          (targetId) => emit('watch', { targetId }),
    startGame:      () => emit('start'),
    place:          (slot, x, y) => emit('place', { slot, x, y }),
    // 合作迷宮建造者：移動（座標是格，可有小數）、指派施工、拆除、取消目前的工作
    moveBuilder:    (x, y) => emit('move', { x, y }),
    buildAt:        (slot, x, y) => emit('build', { slot, x, y }),
    demolish:       (towerId) => emit('demolish', { towerId }),
    cancelJob:      () => emit('cancel-job'),
    keep:           (towerId) => emit('keep', { towerId }),
    merge:          (towerId) => emit('merge', { towerId }),
    combine:        (recipeId, towerId) => emit('combine', { recipeId, towerId }),
    upgradeQuality: () => emit('upgrade-quality'),
    buyLife:        () => emit('buy-life'),
    reroll:         () => emit('reroll'),
    makeWish:       (category, stacks) => emit('wish', { category, stacks }),
    upgradeResearch: (track) => emit('research', { track }),
    removeStone:    (towerId) => emit('remove-stone', { towerId }),
    swap:           (towerId, stoneId) => emit('swap', { towerId, stoneId }),
    undo:           () => emit('undo'),
    ready:          () => emit('ready'),
    setSpeed:       (speed) => emit('set-speed', { speed }),
    setPaused:      (paused) => emit('set-paused', { paused }),
    castSkill:      (skill) => emit('skill', { skill }),
    bossWave:       () => emit('boss-wave'),
    finishNow:      () => emit('finish-now'),
    restart:        () => emit('restart'),
  }
}
