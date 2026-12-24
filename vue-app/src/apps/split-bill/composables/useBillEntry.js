// 帳本頁進出：從網址建立或加入、補名字、被移除或帳本刪除時回入口
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getSavedNickname, saveNickname } from '@/shared/data/identity.js'
import { forgetRoom, rememberRoom } from '../data/recentRooms.js'

export function useBillEntry({ bill, roomState, connect, disconnect, renameRoom }, showToast) {
    const route = useRoute()
    const router = useRouter()
    const needNickname = ref(false)

    function goHome() { disconnect(); router.push({ name: 'split-bill' }) }

    function enter(nickname) {
        const roomId = String(route.query.id || '').toUpperCase()
        needNickname.value = false
        saveNickname(nickname)
        rememberRoom(roomId, nickname)
        connect(roomId, nickname, route.query.create === '1')
    }
    onMounted(() => {
        if (!route.query.id) return goHome()
        const nickname = route.query.nickname?.trim() || getSavedNickname()
        if (nickname) enter(nickname)
        else needNickname.value = true
    })

    function kickedOut(message, type) {
        forgetRoom(roomState.roomId)
        showToast(message, type)
        setTimeout(goHome, 1200)
    }
    watch(() => bill.kicked, (v) => { if (v) kickedOut('你已被移除', 'error') })
    watch(() => bill.roomDeleted, (v) => { if (v) kickedOut('管理員已刪除這個帳本', 'info') })

    // 入口的「最近帳本」顯示名稱
    watch(() => bill.roomName, (n) => {
        if (n) rememberRoom(roomState.roomId, roomState.myNickname, n)
    }, { immediate: true })
    // 建房時在入口填的名稱：管理員第一次拿到帳務狀態後送出
    watch(() => bill.meMemberId, (id) => {
        const wanted = String(route.query.name || '').trim()
        if (id && route.query.create === '1' && wanted && !bill.roomName && roomState.isHost) renameRoom(wanted)
    })

    return { needNickname, enter, goHome }
}
