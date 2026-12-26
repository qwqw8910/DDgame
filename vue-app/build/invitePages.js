// Vite 外掛：讓邀請連結貼到 LINE、Discord 時看得出是哪一款
//
// 網站用 hash 路由，聊天軟體抓預覽時看不到 # 後面的內容，所以每個 App 另外產生一頁 dist/i/<id>/index.html：
// 只有標題、說明、封面，打開後立刻轉到真正的頁面。連結由 src/shared/data/shareLink.js 產生。
// 名稱與說明取自各 App 的 manifest.js，圖片是 public/share/<id>.jpg（npm run generate-share-images）。
import { existsSync, readdirSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SITE = 'https://qwqw8910.github.io/DDgame/' // 預覽圖一定要用完整網址
const SITE_NAME = '甜甜的小秘密'
const HOME_DESCRIPTION = '給朋友與情侶的派對遊戲和生活小工具。挑一個，丟連結給大家就能開始。'
const APPS_DIR = fileURLToPath(new URL('../src/apps/', import.meta.url))
const SHARE_DIR = fileURLToPath(new URL('../public/share/', import.meta.url))

const escapeHtml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function metaTags({ id, title, description }) {
  const image = `${SITE}share/${existsSync(`${SHARE_DIR}${id}.jpg`) ? id : 'default'}.jpg`
  return [
    { name: 'description', content: description },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: SITE_NAME },
    { property: 'og:locale', content: 'zh_TW' },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:image', content: image },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ]
}

async function loadTools() {
  const ids = readdirSync(APPS_DIR, { withFileTypes: true })
    // portal 是首頁本身，manifest 會直接載入 .vue，Node 讀不了
    .filter(d => d.isDirectory() && d.name !== 'portal' && existsSync(`${APPS_DIR}${d.name}/manifest.js`))
    .map(d => d.name)
  const manifests = await Promise.all(ids.map(id => import(pathToFileURL(`${APPS_DIR}${id}/manifest.js`).href)))
  return manifests.map(m => m.default).filter(m => m.tool?.route)
}

function invitePage({ id, tool, routes }, base) {
  const title = `${tool.name}｜${SITE_NAME}`
  const hasRoom = routes.some(r => r.path.endsWith('/room'))
  const tags = metaTags({ id, title, description: `${tool.tagline}${hasRoom ? '。點開連結就能加入。' : ''}` })
    .map(attrs => `    <meta ${Object.entries(attrs).map(([k, v]) => `${k}="${escapeHtml(v)}"`).join(' ')} />`)
  // 有些 App 會把 # 後面拿掉：至少帶到這款的入口，可以自己輸入房號
  const entry = `#${tool.route}`
  return `<!doctype html>
<html lang="zh-TW">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
${tags.join('\n')}
    <script>location.replace(${JSON.stringify(base)} + (location.hash || ${JSON.stringify(entry)}))</script>
  </head>
  <body>
    <a href="${base}${entry}">${escapeHtml(tool.name)}</a>
  </body>
</html>
`
}

export function invitePages() {
  let base = '/'
  return {
    name: 'invite-pages',
    apply: 'build',
    configResolved(config) { base = config.base },
    // 首頁自己的預覽
    transformIndexHtml: () => metaTags({ id: 'default', title: SITE_NAME, description: HOME_DESCRIPTION })
      .map(attrs => ({ tag: 'meta', attrs, injectTo: 'head' })),
    async generateBundle() {
      for (const app of await loadTools()) {
        this.emitFile({ type: 'asset', fileName: `i/${app.id}/index.html`, source: invitePage(app, base) })
      }
    },
  }
}
