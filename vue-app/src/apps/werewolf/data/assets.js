// 月夜村莊 — 視覺素材唯一登記處
// 元件一律透過 WwIcon.vue / RoleCard.vue 顯示，元件內不直接寫 emoji 或圖片路徑。
// 換成真圖片：把圖檔放到 public/werewolf/<分類>/<id>.webp，再把該筆的 img 改成 true。
// img 為 false 時自動退回 icon（emoji）；Phase 2 生圖後只需改這個檔案。
const BASE = `${import.meta.env.BASE_URL}werewolf/`

export const ROLE_ASSETS = {
  wolf:     { icon: '🐺', img: false },
  villager: { icon: '🧑‍🌾', img: false },
  seer:     { icon: '🔮', img: false },
  witch:    { icon: '🧙‍♀️', img: false },
  hunter:   { icon: '🏹', img: false },
  guard:    { icon: '🛡️', img: false },
}

export const ICON_ASSETS = {
  night:       { icon: '🌙', img: false },
  day:         { icon: '☀️', img: false },
  wolfAttack:  { icon: '🐾', img: false },
  antidote:    { icon: '🧪', img: false },
  poison:      { icon: '☠️', img: false },
  guard:       { icon: '🛡️', img: false },
  seerCheck:   { icon: '👁️', img: false },
  hunterShot:  { icon: '🔫', img: false },
  vote:        { icon: '🗳️', img: false },
  dead:        { icon: '🪦', img: false },
  speaking:    { icon: '💬', img: false },
  ballot:      { icon: '📜', img: false },
  sleep:       { icon: '😴', img: false },
  lastwords:   { icon: '🕯️', img: false },
  mute:        { icon: '🔇', img: false },
  offline:     { icon: '📴', img: false },
  winner:      { icon: '👑', img: false },
  bot:         { icon: '🤖', img: false },
}

export const CARD_BACK = { icon: '🌕', img: false, src: `${BASE}cards/card-back.webp` }

export const BG = {
  day:   { src: `${BASE}bg/day.webp`, img: false },
  night: { src: `${BASE}bg/night.webp`, img: false },
  winGood: { src: `${BASE}bg/win-good.webp`, img: false },
  winWolf: { src: `${BASE}bg/win-wolf.webp`, img: false },
  lobbyBanner: { src: `${BASE}bg/lobby-banner.webp`, img: false },
}

export const roleImg = id => (ROLE_ASSETS[id]?.img ? `${BASE}roles/${id}.webp` : null)
export const iconImg = id => (ICON_ASSETS[id]?.img ? `${BASE}icons/${id}.webp` : null)
