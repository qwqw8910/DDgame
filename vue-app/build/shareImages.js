// 產生連結預覽圖：docs/assets/portal-covers/<id>.webp（3:2 封面原圖）→ public/share/<id>.jpg（1200×630）
//
//   npm run generate-share-images     新增或更換封面後執行一次，產生的圖要一起 commit
//
// LINE、Discord、Facebook 的預覽是 1.91:1，直接裁切會切掉角色的頭，所以保留整張封面、把兩側補成底色。
// 只補「邊緣是純背景」的那一側；兩側都有畫面（例如劇本殺）才改用裁切。
// 用 JPG 是因為不是每個聊天軟體的預覽都支援 WebP。
import { mkdir, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const SOURCE = fileURLToPath(new URL('../../docs/assets/portal-covers/', import.meta.url))
const OUTPUT = fileURLToPath(new URL('../public/share/', import.meta.url))
const WIDTH = 1200
const HEIGHT = 630
const STRIP = 24        // 取邊緣多寬來判斷與補色
const PLAIN_LIMIT = 6   // 同一列左右兩端的平均色差（0–255）低於這個值，就當作純背景

// 邊緣這一條橫向有沒有變化：沒有變化才能往外延伸
async function isPlain(cover, left) {
  const { data, info } = await sharp(cover).extract({ left, top: 0, width: STRIP, height: HEIGHT })
    .raw().toBuffer({ resolveWithObject: true })
  let diff = 0
  for (let y = 0; y < HEIGHT; y++) {
    const row = y * STRIP * info.channels
    for (let c = 0; c < 3; c++) diff += Math.abs(data[row + c] - data[row + (STRIP - 1) * info.channels + c])
  }
  return diff / (HEIGHT * 3) < PLAIN_LIMIT
}

async function shareImage(file) {
  const cover = await sharp(SOURCE + file).flatten({ background: '#ffffff' }).resize({ height: HEIGHT }).png().toBuffer()
  const { width } = await sharp(cover).metadata()
  const rightEdge = width - STRIP
  const [left, right] = await Promise.all([isPlain(cover, 0), isPlain(cover, rightEdge)])
  if (!left && !right) return sharp(SOURCE + file).flatten({ background: '#ffffff' }).resize(WIDTH, HEIGHT)

  const gap = WIDTH - width
  const padLeft = !left ? 0 : !right ? gap : Math.floor(gap / 2)
  const pad = (from, size) => sharp(cover).extract({ left: from, top: 0, width: 4, height: HEIGHT })
    .resize(size, HEIGHT, { fit: 'fill' }).png().toBuffer()
  const layers = [{ input: cover, left: padLeft, top: 0 }]
  if (padLeft) layers.push({ input: await pad(0, padLeft), left: 0, top: 0 })
  if (gap - padLeft) layers.push({ input: await pad(width - 4, gap - padLeft), left: padLeft + width, top: 0 })
  return sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: '#ffffff' } }).composite(layers)
}

await mkdir(OUTPUT, { recursive: true })
const covers = (await readdir(SOURCE)).filter(f => f.endsWith('.webp'))
await Promise.all(covers.map(async (file) => {
  const { size } = await (await shareImage(file)).jpeg({ quality: 82, mozjpeg: true })
    .toFile(OUTPUT + file.replace('.webp', '.jpg'))
  console.log(`${file.replace('.webp', '.jpg')}  ${Math.round(size / 1024)} KB`)
}))
