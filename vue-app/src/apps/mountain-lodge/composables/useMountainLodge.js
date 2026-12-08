// ================================================================
//  山中別館殺人事件 — Socket.io Composable
//  socket／房間／狀態的共用部分在 shared/composables/createGameClient.js；本檔只列 lodge:* 遊戲動作。
//
//  伺服器每次牌桌變動都會推一份「該玩家專屬」的完整視圖（lodge:state），
//  前端只負責顯示，不在本地推算任何隱藏資訊。
// ================================================================
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { APP_ID } from '../data/constants.js'

const client = createGameClient({
  namespace: '/mountain-lodge', prefix: 'lodge', appId: APP_ID, defaultMaxPlayers: 6,
})

export function useMountainLodge() {
  const { api, emit } = client.use()
  return {
    ...api,
    setSettings:   (settings) => emit('settings', settings),
    startGame:     () => emit('start'),
    keepCard:      (cardId, passTo) => emit('keep', { cardId, passTo }),
    autoPlay:      () => emit('autoplay'),
    endDiscussion: () => emit('end-discussion'),
    readyToVote:   () => emit('ready-to-vote'),
    vote:          (targetId) => emit('vote', { targetId }),
    forceResult:   () => emit('force-result'),
    revealAbility: (targetId) => emit('reveal', { targetId }),
    showAside:     () => emit('show-aside'),
    playAgain:     () => emit('again'),
  }
}
