// 劇本殺 — 共用樣式字串（照設計系統的膠囊按鈕／卡片寫法，同點格棋）
export const btnBase = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-0 px-5 text-base font-medium transition-[background-color,scale,opacity] duration-150 ease-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none'
export const primaryBtn = `${btnBase} bg-brand text-on-brand`
export const secondaryBtn = `${btnBase} bg-raised text-ink shadow-(--shadow-tile) enabled:hover:bg-fill`
export const ghostBtn = `${btnBase} bg-fill text-ink enabled:hover:bg-hairline`
export const smallBtn = 'inline-flex min-h-9 pointer-coarse:min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border-0 px-3.5 text-sm font-medium transition-[background-color,opacity] duration-150 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
export const tile = 'rounded-tile bg-raised p-4 shadow-(--shadow-tile)'
// 字體分工：襯線字（宋體）＝故事裡的聲音（劇本／幕名、角色名、旁白、必說、手冊、真相、物證）；
//         無襯線字＝遊戲系統（提示、操作說明、區塊標籤、按鈕、倒數）。兩種字一眼就能分開。
// 區塊標籤：系統的小標，無襯線、粗、拉開字距、次要色，不和故事標題搶
export const labelTitle = 'm-0 font-text text-base font-semibold tracking-wider text-ink-muted'
export const sectionTitle = `${labelTitle} mb-2`
// 故事內文：襯線字、行距放寬（見 styles/sm-theme.css 的 .sm-story）
export const storyText = 'sm-story text-ink'
// 線索卡清單：這一欄夠寬（超寬螢幕）就兩張並排，否則一欄。同一排的卡一樣高（跟最高的那張）
export const clueGrid = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-2'
