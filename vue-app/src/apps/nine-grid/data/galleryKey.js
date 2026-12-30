import { getOrCreateKey } from '@/shared/data/identity.js'

// 證明「這些照片是我傳的」的鑰匙。玩家身分在主動離開房間時會重設，不能用來認照片，所以另外存一把。
// 沒有帳號：換裝置或清除瀏覽資料後就找不回來
export const getGalleryKey = () => getOrCreateKey('nine-grid-gallery-key')
