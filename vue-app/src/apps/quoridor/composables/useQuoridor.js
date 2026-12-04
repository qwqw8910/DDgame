// ================================================================
//  步步為營 — Socket.io Composable
//  socket／房間／狀態的共用部分在 shared/composables/createGameClient.js；本檔只列 qd:* 遊戲動作。
//  伺服器每次狀態變動都推一份完整視圖（qd:state）；前端不重寫跳棋規則，
//  合法落點直接用視圖裡的 legalMoves，擋板合法性（含堵路）由伺服器裁決。
// ================================================================
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { APP_ID, MAX_PLAYERS } from '../data/constants.js'

const client = createGameClient({
  namespace: '/quoridor', prefix: 'qd', appId: APP_ID, defaultMaxPlayers: MAX_PLAYERS,
  syncOnJoin: 'always',
  syncOnResume: true,
})

export function useQuoridor() {
  const { api, emit } = client.use()
  return {
    ...api,
    // 房間上限固定 4（實際開局人數由 options.players 決定）
    connect: (roomId, nickname, isCreating = false) => api.connect(roomId, nickname, isCreating, MAX_PLAYERS),
    setOptions: (options) => emit('set-options', { options }),
    start:      () => emit('start'),
    move:       (to) => emit('move', { to }),
    placeWall:  (wall) => emit('wall', { wall }),
    resign:     () => emit('resign'),
    restart:    () => emit('restart'),
  }
}
