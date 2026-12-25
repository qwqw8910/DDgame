// 劇本殺 — 前端常數；與後端共用的部分來自 server/protocol/script-murder.json
import P from '@protocol/script-murder.json'

export const APP_ID = P.appId
export const ROOM_MAX_PLAYERS = P.roomMaxPlayers
export const STEP_LABELS = P.stepLabels
export const PHASE_LABELS = P.phaseLabels
export const EXTEND_MIN = Math.round(P.extendSec / 60)

// 劇本素材放在 public/script-murder/<劇本 id>/
export const assetUrl = (scriptId, file) => (file ? `${import.meta.env.BASE_URL}script-murder/${scriptId}/${file}` : '')

export const FACTION_TEXT = {
    killer: '兇手',
    innocent: '好人',
    detective: '偵探',
    suspect: '嫌疑人',
}

// 公開劇本資料（view.script）：房間頁 provide，線索卡等子元件拿地點、幕次名稱用
export const SM_SCRIPT = Symbol('sm-script')
// 房間頁的時鐘（useNow）：SmTimer 倒數用
export const SM_NOW = Symbol('sm-now')
