// 同詞相遇 v2 按鈕樣式（照設計系統的膠囊按鈕寫法）
const base = 'inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-0 px-6 text-base font-medium transition-[background-color,scale,opacity] duration-150 ease-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none'

export const primaryBtn = `${base} bg-brand text-on-brand`
export const secondaryBtn = `${base} bg-raised text-ink shadow-(--shadow-tile) enabled:hover:bg-fill`
export const ghostBtn = `${base} bg-transparent text-ink-muted enabled:hover:bg-fill`
export const tile = 'rounded-tile bg-raised p-6 shadow-(--shadow-tile) max-sm:p-5'

// 大廳設定
export const selectClass = 'h-11 w-full rounded-inset border-0 bg-fill px-3 text-base text-ink shadow-[inset_0_0_0_1px_var(--color-hairline)] enabled:cursor-pointer disabled:cursor-default disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
export const modeCard = 'flex min-h-11 flex-col gap-1 rounded-inset border-0 p-3 text-left transition-[background-color,box-shadow] duration-150 ease-soft enabled:cursor-pointer disabled:cursor-default motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
export const modeCardOn = 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]'
export const modeCardOff = 'bg-fill shadow-[inset_0_0_0_1px_var(--color-hairline)] enabled:hover:bg-hairline'
export const fieldLabel = 'flex flex-col gap-2 text-base text-ink-muted'

// 小標題與輔助版型（結算與回顧共用）
export const sectionTitle = 'm-0 font-display text-xl font-normal text-ink'
export const insetCard = 'rounded-inset bg-fill shadow-[inset_0_0_0_1px_var(--color-hairline)]'
