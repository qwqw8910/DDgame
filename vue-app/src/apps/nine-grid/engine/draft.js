// 草稿：每一步都存，重新整理後可以接著畫。瀏覽器禁止儲存或空間滿了就當作沒有草稿

const VERSION = 1

export const createDraft = key => ({
  save(data) {
    try { localStorage.setItem(key, JSON.stringify({ v: VERSION, ...data })) } catch { /* 存不了就不存 */ }
  },
  load() {
    try {
      const data = JSON.parse(localStorage.getItem(key))
      return data?.v === VERSION ? data : null
    } catch { return null }
  },
  clear() {
    try { localStorage.removeItem(key) } catch { /* 本來就沒存進去 */ }
  },
})
