// 擺盤模式：圖片網址、本機存檔（最高分、解鎖、今日挑戰）、日期
import { MAPS, DEFAULT_MAP, UNLOCKS } from '@gt-plates/index.mjs'

/** path 例如 'towers/G'、'map/cake'（public/gem-td/ 底下，不含副檔名） */
export const plateImage = path => `${import.meta.env.BASE_URL}gem-td/${path}.webp`

const KEY = 'gem-td-plates'
const EMPTY = { map: DEFAULT_MAP, bests: {}, runs: 0, unlocked: 0, daily: {}, tips: {} }

export function loadSave() {
  let raw = null
  try { raw = JSON.parse(localStorage.getItem(KEY)) } catch { /* 壞掉的存檔當作沒有 */ }
  const save = { ...structuredClone(EMPTY), ...(raw && typeof raw === 'object' ? raw : {}) }
  if (!MAPS[save.map]) save.map = DEFAULT_MAP
  save.unlocked = Math.min(UNLOCKS.length, Math.max(0, Math.trunc(save.unlocked) || 0))
  for (const k of ['bests', 'daily', 'tips']) if (!save[k] || typeof save[k] !== 'object') save[k] = {}
  return save
}
export function writeSave(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)) } catch { /* 無痕模式就不存 */ }
}
/** 本地日期 YYYY-MM-DD；今日挑戰用它當種子 */
export const todayKey = () => new Date().toLocaleDateString('sv')
export const dailySeed = key => Number(key.replaceAll('-', ''))
