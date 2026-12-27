// App 封面插畫（貼紙風，768×512 webp）：檔名 = App id；首頁卡片與「換個遊戲」共用
export const COVERS = Object.fromEntries(
  Object.entries(import.meta.glob('../../assets/portal-covers/*.webp', { eager: true, import: 'default' }))
    .map(([path, url]) => [path.split('/').pop().replace('.webp', ''), url])
)
