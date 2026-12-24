// 提示輸入的即時檢查（送出後伺服器 filterLogic.validateHint 會再驗一次）
import { isHanChar } from './compose.js'

const NOT_CHINESE = /[0-9a-zA-Z\u0000-\u007F\p{P}\p{S}\p{Emoji}]/u

export const stripSpaces = text => text.replace(/\s/g, '')
export const countHan = text => [...stripSpaces(text)].filter(isHanChar).length

// 回傳錯誤訊息；沒問題就是空字串
export function checkHint(text, maxChars, word = '') {
    const stripped = stripSpaces(text)
    if (NOT_CHINESE.test(stripped)) return '只能輸入中文字，不可含數字、標點或英文'
    const count = countHan(stripped)
    if (count > maxChars) return `請輸入 1 ～ ${maxChars} 個中文字，目前輸入了 ${count} 個`
    const wordChars = new Set([...word])
    const forbidden = [...new Set([...stripped].filter(c => wordChars.has(c)))]
    return forbidden.length ? `提示中不可含有題目的字「${forbidden.join('、')}」` : ''
}
