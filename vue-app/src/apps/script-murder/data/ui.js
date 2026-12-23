// 劇本殺 — 共用樣式字串（照設計系統的膠囊按鈕／卡片寫法，同點格棋）
export const btnBase = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-0 px-5 text-base font-medium transition-[background-color,scale,opacity] duration-150 ease-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none'
export const primaryBtn = `${btnBase} bg-brand text-on-brand`
export const secondaryBtn = `${btnBase} bg-raised text-ink shadow-(--shadow-tile) enabled:hover:bg-fill`
export const ghostBtn = `${btnBase} bg-fill text-ink enabled:hover:bg-hairline`
export const smallBtn = 'inline-flex min-h-9 pointer-coarse:min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border-0 px-3.5 text-sm font-medium transition-[background-color,opacity] duration-150 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
export const tile = 'rounded-tile bg-raised p-4 shadow-(--shadow-tile)'
export const sectionTitle = 'm-0 mb-2 font-display text-xl font-normal text-ink'
