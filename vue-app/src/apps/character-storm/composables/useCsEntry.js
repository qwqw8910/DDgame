// 房間頁進出：從網址建房或加入、補暱稱、回大廳
// 這款離開頁面時刻意不斷線（讓重連機制生效），所以不用 shared 的 useRoomEntry
import { ref, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getSavedNickname, saveNickname } from '@/shared/data/identity.js'
import { useSwitchGame } from '@/shared/composables/useSwitchGame.js'
import { useRename } from '@/shared/composables/useRename.js'
import { THEME_ALL } from '../data/themes.js'

export function useCsEntry(game) {
    const route = useRoute()
    const router = useRouter()
    useSwitchGame(game)
    useRename(game)
    const needNickname = ref(false)
    const roomId = (route.query.id || '').toUpperCase()

    function enter(nickname) {
        const { create, max, theme, spy } = route.query
        const isCreating = create === '1'
        // 建立房間後立即把 create=1 從 URL 移除，避免 F5 重整時觸發重建
        if (isCreating) router.replace({ name: 'character-storm-room', query: { id: roomId, nickname } })
        game.connect(roomId, nickname, isCreating, parseInt(max) || 12, parseInt(theme ?? String(THEME_ALL)), spy === '1')
    }

    function joinWithNickname(nickname) {
        saveNickname(nickname)
        needNickname.value = false
        enter(nickname)
    }

    function goLobby() {
        game.disconnect()
        router.push({ name: 'character-storm' })
    }

    async function leave() {
        try { await game.leaveRoom() } catch { /* 離開失敗也照樣回大廳 */ }
        goLobby()
    }

    onMounted(() => {
        if (!roomId) { router.push({ name: 'character-storm' }); return }
        const nickname = route.query.nickname?.trim() || getSavedNickname()
        if (nickname) enter(nickname)
        else needNickname.value = true
    })

    // GAME_STARTED → 自動導回大廳（真的是新玩家誤入進行中的房間）
    watch(() => game.state.errorCode, (code) => {
        if (code === 'GAME_STARTED') setTimeout(() => router.replace({ name: 'character-storm' }), 2500)
    })

    return { needNickname, joinWithNickname, goLobby, leave, goHome: () => router.push({ path: '/' }) }
}
