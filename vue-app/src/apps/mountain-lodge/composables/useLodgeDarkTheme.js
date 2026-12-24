import { createForcedTheme } from '@/shared/composables/createForcedTheme.js'
import '../styles/lodge-theme.css'

// 山中別館固定深色，並掛 data-app="lodge"（觸發 lodge-theme.css 的別館配色，名稱不能改）
export const useLodgeDarkTheme = createForcedTheme({ app: 'lodge' })
