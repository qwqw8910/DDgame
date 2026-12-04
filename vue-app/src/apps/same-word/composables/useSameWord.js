// ================================================================
//  同詞相遇 — Socket.io Composable
//  socket／房間／狀態的共用部分在 shared/composables/createGameClient.js；本檔只列 sw:* 遊戲動作。
//  伺服器每次狀態變動都推一份「該觀看者專屬」的完整視圖（sw:state）。
// ================================================================
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { APP_ID } from '../data/constants.js'

const client = createGameClient({
  namespace: '/same-word', prefix: 'sw', appId: APP_ID, defaultMaxPlayers: 8,
  syncOnJoin: 'always',
  syncOnResume: true,
})

export function useSameWord() {
  const { api, emit } = client.use()
  return {
    ...api,
    setOptions:    (options) => emit('set-options', { options }),
    start:         () => emit('start'),
    submit:        (word) => emit('submit', { word }),
    react:         (targetId, emoji) => emit('react', { targetId, emoji }),
    submitSegment: (text) => emit('segment', { text }),
    vote:          (index, value) => emit('vote', { index, value }),
    endVoting:     () => emit('end-voting'),
    nextRound:     () => emit('next-round'),
    finishNow:     () => emit('finish-now'),
    restart:       () => emit('restart'),
  }
}
