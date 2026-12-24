import { createForcedTheme } from '@/shared/composables/createForcedTheme.js'
import '../styles/sm-theme.css'
import '../styles/sm-evidence.css'

// 劇本殺固定用黑色電影風主題（配色覆蓋在 styles/sm-theme.css）；入口頁與房間頁都會用
export const useSmTheme = createForcedTheme({ app: 'script-murder' })
