// ================================================================
//  App 註冊表：彙整 src/apps/*/manifest.js
//
//  新增 App：在 apps/<id>/ 建 manifest.js（default export），router 與首頁卡片會自動出現，
//  不需要再改 router/index.js 或首頁清單。
//
//  manifest 欄位：
//    id      {string}   與資料夾同名的 slug
//    order   {number}   首頁排序（小的在前）；tool 為 null 時不需要
//    tool    {Tool|null} 首頁卡片；null = 不登記進首頁（例如入口首頁本身）
//    routes  {RouteRecordRaw[]} 這個 App 的路由（頁面用 () => import() 依路由拆 chunk）
//            首頁／大廳這類「重新整理不會中斷任何事」的頁面加 meta: { autoUpdate: true }（見 PwaPrompt.vue）
//
//  Tool 欄位：
//    name        顯示用名稱
//    tagline     卡片副標題（15 字以內）
//    description 卡片說明文字（30 字以內）
//    emoji       工具 emoji（首頁改用封面插畫：放 src/assets/portal-covers/<id>.webp（768×512）；沒放的會顯示 default.webp；連結預覽圖另外用 npm run generate-share-images 產生）
//    color       （已停用）舊版卡片主題色；保留欄位以免其他地方引用
//    route       vue-router 內部路由（優先使用）
//    externalUrl 外部連結（null = 使用 route）
//    status      'live' | 'beta' | 'coming-soon'
//    tags        類型標籤；首頁卡片會列出；含「多人」的放首頁上方，其餘放下方
// ================================================================

const modules = import.meta.glob('./*/manifest.js', { eager: true, import: 'default' })

export const manifests = Object.values(modules)

// 所有 App 的路由（每個 path / name 只能出現一次）
export const routes = manifests.flatMap(m => m.routes ?? [])

// 首頁卡片清單（依 order 排序）
export const tools = manifests
  .filter(m => m.tool)
  .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity))
  .map(m => ({ id: m.id, ...m.tool }))

if (import.meta.env.DEV) {
  for (const key of ['path', 'name']) {
    const seen = new Set()
    for (const r of routes) {
      if (seen.has(r[key])) console.error(`[registry] 路由 ${key} 重複：${r[key]}`)
      seen.add(r[key])
    }
  }
}
