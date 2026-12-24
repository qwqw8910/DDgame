// 需要先確認的操作（刪支出、移除成員、移交、離開、刪帳本）與各種複製連結
import { computed, ref } from 'vue'
import { forgetRoom } from '../data/recentRooms.js'

// 房間模組以 playerId 操作，帳務成員以名稱對應
const normalize = (s) => String(s ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

export function useBillActions(split, { showToast, goHome }) {
    const { roomState } = split

    // ── 確認視窗 ──────────────────────────────────────────────
    const confirm = ref(null)   // { title, text, okText?, danger?, run }
    const ask = (question) => { confirm.value = question }
    function runConfirm() {
        const c = confirm.value
        confirm.value = null
        c?.run()
    }

    const askDeleteExpense = (x) => ask({
        title: '刪除支出', text: `確定刪除「${x.title}」？之後可以在「顯示已刪除」中復原。`, okText: '刪除',
        run: () => split.deleteExpense(x.id),
    })

    // ── 成員 ──────────────────────────────────────────────────
    function playerOf(m) {
        const player = roomState.players.find(p => normalize(p.nickname) === normalize(m.name))
        if (!player) showToast('找不到這位成員的連線資料', 'error')
        return player
    }
    function kick(m) {
        if (m.isVirtual) {
            return ask({
                title: '移除成員', text: `確定移除「${m.name}」？帳目會保留，之後以同名加入即可接回。`, okText: '移除',
                run: () => split.removeVirtualMember(m.id),
            })
        }
        const p = playerOf(m)
        if (p) ask({
            title: '移除成員', text: `確定移除「${m.name}」？帳目會保留，對方以同名重新加入即可接回。`, okText: '移除',
            run: () => split.kickPlayer(p.id),
        })
    }
    function transferTo(m) {
        const p = playerOf(m)
        if (p) ask({
            title: '移交管理員', text: `確定把管理員移交給「${m.name}」？移交後你就不能管理成員與帳本設定。`, okText: '移交',
            run: () => split.transferHost(p.id),
        })
    }

    // ── 帳本 ──────────────────────────────────────────────────
    const leave = () => ask({
        title: '離開帳本', text: '確定離開帳本？你的帳目會保留，之後用同一個名字回來就能接回。', okText: '離開',
        run: () => { split.leaveRoom(); forgetRoom(roomState.roomId); goHome() },
    })
    const removeRoom = () => ask({
        title: '刪除帳本', text: '是否永久刪除整個帳本與所有帳務？刪除後將無法復原。', okText: '永久刪除', danger: true,
        run: () => split.deleteRoom(),
    })

    // ── 複製 ──────────────────────────────────────────────────
    const inviteLink = computed(() => `${window.location.href.split('#')[0]}#/split-bill?room=${roomState.roomId}`)
    const writeText = (text) => navigator.clipboard.writeText(text).catch(() => {})
    function copyLink() {
        split.copyInviteLink()
        showToast('邀請連結已複製 🔗', 'success')
    }
    function copyMemberLink(m) {
        writeText(`${inviteLink.value}&nickname=${encodeURIComponent(m.name)}`)
        showToast(`已複製給「${m.name}」的專屬連結 🔗`, 'success')
    }
    function copyCode() {
        writeText(roomState.roomId)
        showToast('帳本代碼已複製', 'success')
    }

    return {
        confirm, ask, runConfirm, askDeleteExpense, kick, transferTo, leave, removeRoom,
        inviteLink, copyLink, copyMemberLink, copyCode,
    }
}
