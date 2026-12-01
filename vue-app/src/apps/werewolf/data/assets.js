// 月夜村莊 — 視覺素材唯一登記處
// 元件一律透過 WwIcon.vue / RoleCard.vue 顯示，元件內不直接寫 emoji 或圖片路徑。
// 換成真圖片：把圖檔放到 public/werewolf/<分類>/<id>.webp，再把該筆的 img 改成 true。
// 角色 art：整張立繪（roles/<id>.webp，2:3），只給 RoleCard 當牌面；小圖示（座位、回放）仍用 emoji，故 img 維持 false。
// img 為 false 時自動退回 icon（emoji）；Phase 2 生圖後只需改這個檔案。
const BASE = `${import.meta.env.BASE_URL}werewolf/`

export const ROLE_ASSETS = {
  wolf:     { icon: '🐺', img: false, art: true },
  villager: { icon: '🧑‍🌾', img: false, art: true },
  seer:     { icon: '🔮', img: false, art: true },
  witch:    { icon: '🧙‍♀️', img: false, art: true },
  hunter:   { icon: '🏹', img: false, art: true },
  guard:    { icon: '🛡️', img: true, art: true },
  prankster: { icon: '🎭', img: false, art: true },
}

export const ICON_ASSETS = {
  night:       { icon: '🌙', img: true },
  day:         { icon: '☀️', img: true },
  wolfAttack:  { icon: '🐾', img: true },
  antidote:    { icon: '🧪', img: true },
  poison:      { icon: '☠️', img: true },
  guard:       { icon: '🛡️', img: true, art: true },
  seerCheck:   { icon: '👁️', img: true },
  hunterShot:  { icon: '🔫', img: true },
  vote:        { icon: '🗳️', img: true },
  dead:        { icon: '🪦', img: true },
  speaking:    { icon: '💬', img: true },
  ballot:      { icon: '📜', img: true },
  sleep:       { icon: '😴', img: true },
  lastwords:   { icon: '🕯️', img: true },
  mute:        { icon: '🔇', img: true },
  offline:     { icon: '📴', img: true },
  winner:      { icon: '👑', img: true },
  bot:         { icon: '🤖', img: false },
}

export const CARD_BACK = { icon: '🌕', img: true, src: `${BASE}cards/card-back.webp` }

export const BG = {
  day:   { src: `${BASE}bg/day.webp`, img: true },
  night: { src: `${BASE}bg/night.webp`, img: true },
  winGood: { src: `${BASE}bg/win-good.webp`, img: true },
  winWolf: { src: `${BASE}bg/win-wolf.webp`, img: true },
  lobbyBanner: { src: `${BASE}bg/lobby-banner.webp`, img: true },
}

export const AVATAR = { img: true, count: 12 }
export const avatarImg = i => (AVATAR.img ? `${BASE}avatars/avatar-${String((Math.abs(i) % AVATAR.count) + 1).padStart(2, '0')}.webp` : null)

export const roleImg = id => (ROLE_ASSETS[id]?.img ? `${BASE}roles/${id}.webp` : null)
export const roleArt = id => (ROLE_ASSETS[id]?.art ? `${BASE}roles/${id}.webp` : null)
export const iconImg = id => (ICON_ASSETS[id]?.img ? `${BASE}icons/${id}.webp` : null)
