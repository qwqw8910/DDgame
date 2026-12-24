// 劇本殺 — 結局短片的時間計算（分鏡資料是劇本 truth.film，格式見 docs/script-murder-spec.md 第 3 節）

export const LEAD_MS = 1400        // 鏡頭開始到第一句字幕：時鐘跳動、人物入場
const LINE_MS = 800                // 每句字幕的基本停留
const CHAR_MS = 140                // 每個字再加多少
const TAIL_MS = 600                // 最後一句之後多停一下

// 一個鏡頭的節奏：cues＝每句字幕出現的時間點，total＝整個鏡頭多長（毫秒）
export function shotTiming(shot) {
    let at = LEAD_MS
    const cues = (shot?.lines ?? []).map((line) => {
        const start = at
        at += LINE_MS + line.length * CHAR_MS
        return start
    })
    return { cues, total: at + TAIL_MS }
}

// 「18:45」→ 當天第幾分鐘；不是時刻的文字（例如「前一晚」）回傳 null
export function minutesOf(t) {
    const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '')
    return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
export const clockText = min => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
