// 月夜村莊 — 快速陣營標記（Quick Tags）：點座位貼貼紙，只存在自己的瀏覽器，不送伺服器。
// 依「房號 + 第幾局」存 localStorage，換局自動清空。
import { reactive, watch } from 'vue'

export const TAGS = [
    { id: 'seer',    emoji: '🔍', label: '預言家' },
    { id: 'witch',   emoji: '🧪', label: '女巫' },
    { id: 'guard',   emoji: '🛡️', label: '守衛' },
    { id: 'hunter',  emoji: '🏹', label: '獵人' },
    { id: 'wolf',    emoji: '🐺', label: '疑狼' },
    { id: 'good',    emoji: '👍', label: '偏良' },
    { id: 'unknown', emoji: '❓', label: '未知' },
]
export const TAG_MAX_PER_SEAT = 2
const tagEmoji = Object.fromEntries(TAGS.map(t => [t.id, t.emoji]))
export const emojiOfTag = id => tagEmoji[id] ?? ''

const KEY = 'ww-tags'

// roomIdRef / gameNoRef：getter 函式，回傳目前房號與局數
export function useWwTags(getRoomId, getGameNo) {
    const tags = reactive({}) // seatId → [tagId]

    function load() {
        for (const k of Object.keys(tags)) delete tags[k]
        try {
            const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
            if (raw && raw.roomId === getRoomId() && raw.gameNo === getGameNo()) Object.assign(tags, raw.tags ?? {})
        } catch { /* 略過 */ }
    }
    function save() {
        try { localStorage.setItem(KEY, JSON.stringify({ roomId: getRoomId(), gameNo: getGameNo(), tags: { ...tags } })) } catch { /* 略過 */ }
    }

    watch(() => [getRoomId(), getGameNo()], load, { immediate: true })

    // 貼 / 取消；每個座位最多 2 張，滿了就擠掉最舊的
    function toggle(seatId, tagId) {
        const cur = [...(tags[seatId] ?? [])]
        const i = cur.indexOf(tagId)
        if (i >= 0) cur.splice(i, 1)
        else { cur.push(tagId); while (cur.length > TAG_MAX_PER_SEAT) cur.shift() }
        if (cur.length) tags[seatId] = cur
        else delete tags[seatId]
        save()
    }
    function clear(seatId) { delete tags[seatId]; save() }

    return { tags, toggle, clear }
}
