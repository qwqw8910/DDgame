// ================================================================
//  劇本殺 — Socket.io Composable
//  socket／房間／狀態的共用部分在 shared/composables/createGameClient.js；本檔只列 sm:* 遊戲動作。
//  伺服器每次狀態變動都推一份「每人視圖」（sm:state）：自己的手冊、自己持有的線索只在自己的視圖裡。
// ================================================================
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { APP_ID, ROOM_MAX_PLAYERS } from '../data/constants.js'

const client = createGameClient({
    namespace: '/script-murder', prefix: 'sm', appId: APP_ID, defaultMaxPlayers: ROOM_MAX_PLAYERS,
    syncOnJoin: 'always',
    syncOnResume: true,
})

export function useScriptMurder() {
    const { api, emit } = client.use()
    return {
        ...api,
        connect: (roomId, nickname, isCreating = false) => api.connect(roomId, nickname, isCreating, ROOM_MAX_PLAYERS),
        selectScript: (scriptId) => emit('select-script', { scriptId }),
        setBots: (count) => emit('bots', { count }),   // 測試用電腦：人數、'fill'（補滿）或 0（移除）
        setHostGm: (on) => emit('host-gm', { on }),    // 房主當主持人（不參加遊戲）
        start: () => emit('start'),
        setReady: (ready) => emit('ready', { ready }),
        next: () => emit('next'),
        briefNext: () => emit('brief-next'),
        extend: () => emit('extend'),
        search: (clueId) => emit('search', { clueId }),
        deep: (clueId) => emit('deep', { clueId }),
        poll: (roleId) => emit('poll', { roleId }),
        vote: (roleId) => emit('vote', { roleId }),
        restart: () => emit('restart'),
    }
}
