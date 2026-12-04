// ================================================================
//  月夜村莊（狼人殺）— Socket.io Composable
//  socket／房間／狀態的共用部分在 shared/composables/createGameClient.js；本檔只列 ww:* 遊戲動作。
//
//  伺服器每次變動都推一份「該玩家專屬」的完整視圖（ww:state），
//  前端只負責顯示，不在本地推算任何隱藏資訊。
// ================================================================
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { APP_ID } from '../data/constants.js'

const client = createGameClient({
  namespace: '/werewolf', prefix: 'ww', appId: APP_ID, defaultMaxPlayers: 6,
  syncOnResume: true, // 切回前景：索取最新視圖（背景期間可能漏掉事件）
})

export function useWerewolf() {
  const { api, emit } = client.use()
  return {
    ...api,
    setSettings:  (patch) => emit('settings', patch),
    setBots:      (size) => emit('bots', { size }),
    startGame:    () => emit('start'),
    confirmRole:  () => emit('confirm-role'),
    setPrank:     (targetId, text) => emit('set-prank', { targetId, text }),
    nightAct:     (payload) => emit('night-act', payload),
    guess:        (target) => emit('guess', { target }),
    prankVerdict: (verdict) => emit('prank-verdict', { verdict }),
    wolfChat:     (text) => emit('wolf-chat', { text }),
    endSpeech:    () => emit('speak-end'),
    endLastWords: () => emit('lastwords-end'),
    hunterShoot:  (target) => emit('hunter-shoot', { target }),
    vote:         (target) => emit('vote', { target }),
    playAgain:    () => emit('again'),
  }
}
