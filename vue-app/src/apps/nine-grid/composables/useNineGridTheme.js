import { createForcedTheme } from '@/shared/composables/createForcedTheme.js'

// 修圖工作室固定淺色：黃色洞洞板是整個畫面的主角（色值在 styles/nine-grid.css）
export const useNineGridTheme = createForcedTheme({ app: 'nine-grid', theme: 'light' })
