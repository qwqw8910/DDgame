// 角色名稱固定顏色：依劇本角色順序分配，死者另用一色。
// 名稱（含別名：簡稱、稱謂）出現在任何文字裡都會對到同一個角色、套上同一個顏色，
// 並在每段文字第一次提到時補上扮演者暱稱（見 SmText.vue）。顏色值在 SmText.vue 的 CSS 變數。
export const SM_NAMES = Symbol('sm-names')
// 角色 id → 扮演者顯示名（自己是「你」）
export const SM_CAST = Symbol('sm-cast')

const PALETTE = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// script：view.script（公開劇本資料）。回傳 { re, colorOf(name), roleOf(name) }；沒有劇本時回傳 null
export function buildNameIndex(script) {
    if (!script?.roles?.length) return null
    const map = new Map() // 名稱 → { color, roleId }（死者 roleId 為 null）
    script.roles.forEach((r, i) => {
        const color = PALETTE[i % PALETTE.length]
        for (const n of [r.name, ...(r.aliases ?? [])]) if (n) map.set(n, { color, roleId: r.id })
    })
    if (script.victim?.name) {
        for (const n of [script.victim.name, ...(script.victim.aliases ?? [])]) map.set(n, { color: 'victim', roleId: null })
    }
    // 長的名稱先比對，「張浩然」不會被拆成「張」+「浩然」
    const names = [...map.keys()].sort((a, b) => b.length - a.length)
    return {
        re: new RegExp(names.map(escape).join('|'), 'g'),
        colorOf: n => map.get(n)?.color ?? null,
        roleOf: n => map.get(n)?.roleId ?? null,
    }
}

// 角色 id → 扮演者顯示名；大廳還沒分配角色（沒有 seats）時是空的
export function buildCast(view, myId) {
    const cast = new Map()
    for (const s of view?.seats ?? []) {
        cast.set(s.roleId, s.playerId === myId ? '你' : view.names?.[s.playerId] ?? '')
    }
    return cast
}

export function roleColorVar(script, roleId) {
    const i = script?.roles?.findIndex(r => r.id === roleId) ?? -1
    return i < 0 ? null : `var(--sm-${PALETTE[i % PALETTE.length]})`
}

export function splitNames(text, index) {
    const s = String(text ?? '')
    if (!index || !s) return [{ text: s }]
    const out = []
    let last = 0
    for (const m of s.matchAll(index.re)) {
        if (m.index > last) out.push({ text: s.slice(last, m.index) })
        out.push({ text: m[0], color: index.colorOf(m[0]), roleId: index.roleOf(m[0]) })
        last = m.index + m[0].length
    }
    if (last < s.length) out.push({ text: s.slice(last) })
    return out
}
