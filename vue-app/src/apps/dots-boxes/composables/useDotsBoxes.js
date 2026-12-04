// ================================================================
//  點格棋 — Socket.io Composable
//  socket／房間／狀態的共用部分在 shared/composables/createGameClient.js；本檔只列 db:* 遊戲動作。
//  伺服器每次狀態變動都推一份完整視圖（db:state），觀戰者與玩家同一份，只有 mySeat 不同。
// ================================================================
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { APP_ID, MAX_PLAYERS } from '../data/constants.js'

const client = createGameClient({
  namespace: '/dots-boxes', prefix: 'db', appId: APP_ID, defaultMaxPlayers: MAX_PLAYERS,
  syncOnJoin: 'always',  // 觀戰者不會觸發伺服器的 onPlayerJoined，主動索取自己的視圖
  syncOnResume: true,    // 切回前景：補拿背景期間漏掉的 db:state（iOS 凍結時伺服器推的狀態會遺失）
})

export function useDotsBoxes() {
  const { api, emit } = client.use()
  return {
    ...api,
    // 人數固定 2 人，不開放呼叫端指定
    connect: (roomId, nickname, isCreating = false) => api.connect(roomId, nickname, isCreating, MAX_PLAYERS),
    setOptions: (options) => emit('set-options', { options }),
    start:      () => emit('start'),
    move:       (edge) => emit('move', { edge }),
    resign:     () => emit('resign'),
    restart:    () => emit('restart'),
  }
}
