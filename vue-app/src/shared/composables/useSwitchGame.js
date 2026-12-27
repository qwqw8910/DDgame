// ================================================================
//  換個遊戲：房主選另一款，全房一起搬到新房間，不用重新發連結（後端 server/room/switchGame.js）
//
//  房間頁呼叫一次 useSwitchGame(client)，之後頁面裡任何地方都能放 <SwitchGameButton />（只有房主看得到）。
//  useRoomEntry 與 RoomLobby 已經接好，新遊戲只要在 manifest 填 party，並在結算畫面加一顆按鈕。
// ================================================================
import { computed, inject, onUnmounted, provide, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { generateRoomId } from '@/shared/data/identity.js'

// 可以互相換的遊戲：main.js 從 apps/registry.js 提供（shared 不 import apps）
export const PARTY_GAMES = Symbol('partyGames')
// 給 SwitchGameButton 用的狀態
export const SWITCH_GAME = Symbol('switchGame')

const WAIT_MS = 10000 // 等伺服器回覆的上限，過了就讓房主再按一次

// 還差幾個人才能開始（坐不下的不算）
function missingFor({ min, max, counts }, people) {
  const need = counts ? counts.find(n => n >= people) ?? max : min
  return Math.max(0, need - people)
}

/** @param {object} client  createGameClient().use().api（或展開它的遊戲 composable） */
export function useSwitchGame(client) {
  const { state, roomState } = client
  const router = useRouter()
  const games = inject(PARTY_GAMES, [])

  // ── 房主：選遊戲 ──────────────────────────────────────────────
  const people = computed(() => roomState.players.filter(p => p.is_online).length + roomState.spectators.length)
  // 現在人數就能玩的排前面，再來是還差人的，坐不下的排最後
  const choices = computed(() => games
    .filter(g => g.id !== roomState.room?.app_id)
    .map(g => ({ ...g, missing: missingFor(g, people.value), tooMany: people.value > g.max }))
    .sort((a, b) => (a.tooMany - b.tooMany) || (a.missing - b.missing)))

  const switching = ref(false)
  let timer = null
  function setSwitching(on) {
    clearTimeout(timer)
    switching.value = on
    if (on) timer = setTimeout(() => { switching.value = false }, WAIT_MS)
  }
  function switchTo(game) {
    if (switching.value || !roomState.connected) return
    setSwitching(true)
    client.switchGame({ appId: game.id, roomId: generateRoomId(), maxPlayers: game.max })
  }
  watch(() => state.error, (message) => { if (message) setSwitching(false) })

  provide(SWITCH_GAME, reactive({
    available: computed(() => roomState.isHost && choices.value.length > 0),
    connected: computed(() => roomState.connected),
    people, choices, switching, switchTo,
  }))

  // ── 所有人：房間搬走了就跟過去（剛被通知，或用舊房號進來）──────
  watch(() => roomState.movedTo, async (to) => {
    if (!to) return
    const game = games.find(g => g.id === to.appId)
    // replace：按返回鍵不會又進到舊房間。找不到這款＝這一頁還是舊版，回首頁拿新版
    await router.replace(game ? { name: game.room, query: { id: to.roomId, nickname: roomState.myNickname } } : '/')
    client.disconnect() // 有些遊戲離開頁面時不會自己斷線
  })

  onUnmounted(() => clearTimeout(timer))
}
