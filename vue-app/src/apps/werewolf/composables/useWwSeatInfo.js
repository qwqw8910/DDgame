// 月夜村莊 — 座位上要顯示的資料（2D 盤面 WolfBoard 與 3D 營火 WolfCampfire 共用，兩邊顯示的永遠一致）
// props 是 WolfBoard / WolfCampfire 的 props（view、phase、me、seatById、isSpeaker …）。
import { CAUSE_LABELS, ROLES } from '../data/constants.js'
import { emojiOfTag } from './useWwTags.js'
import { EMOTE_ICON, ITEM_ICON } from '../data/play.js'

export function useWwSeatInfo(props) {
    // 座位發光只依公開資訊（發言 / 遺言 / 開槍）；夜晚行動者不發光，避免洩漏身份
    const isActing = id => props.isSpeaker(id) || ((props.phase === 'lastwords' || props.phase === 'hunter') && props.view?.actorId === id)

    // 座位上的數字徽章：狼人提名數（夜晚）、得票數（放逐結果）
    function seatCount(id) {
        if (props.phase === 'night' && props.me?.prompt?.step === 'wolves') {
            return Object.values(props.me.wolfMarks ?? {}).filter(t => t === id).length
        }
        if (props.phase === 'exile') return props.view.lastVote?.counts?.[id] ?? 0
        return 0
    }

    // 預言家查驗結果掛在座位上
    function checkOf(id) {
        const log = props.me?.seerLog
        if (!log || !props.seatById[id]?.alive || props.seatById[id].role) return null
        return [...log].reverse().find(r => r.targetId === id) ?? null
    }

    return { isActing, seatCount, checkOf }
}

// 座位狀態文字（與 WolfSeat 一致）：{ text, tone }；tone 對應文字顏色 class
export function seatStatus({ seat, speaking, check, revealing }) {
    if (revealing) {
        const name = ROLES[seat.role]?.name ?? ''
        // text 是完整說明（aria-label 用）；short 只有身份名稱（畫面上的標籤用，避免相鄰標籤文字互相蓋住）
        return { text: seat.alive ? name : `${name}・${seat.left ? '離開' : (CAUSE_LABELS[seat.cause] ?? '出局')}`, short: name, tone: 'text-ink-faint' }
    }
    if (!seat.alive) return { text: seat.left ? '已離開' : (CAUSE_LABELS[seat.cause] ?? '出局'), tone: 'text-ink-faint' }
    if (speaking) return { text: '發言中', tone: 'text-lemon' }
    if (check) return { text: check.isWolf ? '查驗：狼人' : '查驗：好人', tone: check.isWolf ? 'text-ruby' : 'text-success-text' }
    return { text: '', tone: 'text-ink-faint' }
}

export function seatAria({ seat, isMe, status, selected, tags }) {
    const emojis = tags.map(emojiOfTag).filter(Boolean)
    return `${seat.seatNo} 號 ${seat.nickname}${isMe ? '（我）' : ''}${status ? `，${status}` : ''}${selected ? '，已選取' : ''}${emojis.length ? `，我的標記 ${emojis.join('')}` : ''}`
}

// 這個座位上現在要飄出來的小圖示（收到的互動）：自己做的動作、被丟中的東西、添柴。2D 座位格與 3D 標籤共用
export function floatsFor(id, events) {
    const out = []
    for (const e of events ?? []) {
        if (e.kind === 'emote' && e.from === id) out.push({ n: e.n, icon: EMOTE_ICON[e.name] ?? '✋' })
        else if (e.kind === 'throw' && e.target === id) out.push({ n: e.n, icon: ITEM_ICON[e.item] ?? '🍅', hit: true })
        else if (e.kind === 'fuel' && e.from === id) out.push({ n: e.n, icon: '🔥' })
    }
    return out
}
