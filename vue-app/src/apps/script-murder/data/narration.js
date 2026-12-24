// 劇本殺 — 旁白分段：連續以圈號（①②③…）開頭的行合成一個清單
//   { text } 一段文字，{ list: true, items: [{ mark, text }] } 編號清單
const MARK = /^([\u2460-\u2473])\s*/

export function narrationBlocks(lines = []) {
    const out = []
    for (const line of lines) {
        const m = line.match(MARK)
        if (!m) { out.push({ text: line }); continue }
        const item = { mark: m[1], text: line.slice(m[0].length) }
        const last = out[out.length - 1]
        if (last?.list) last.items.push(item)
        else out.push({ list: true, items: [item] })
    }
    return out
}
